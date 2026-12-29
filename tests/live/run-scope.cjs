'use strict';
// Ends everything that a run of Claude Code has started, once the run is over. Killing Claude Code alone is not
// enough: a shell command goes on. Nor is following the IDs of the parents, because Git Bash on Windows and a
// command in the background of a shell leave processes whose parent has ended.
//
// Windows: a helper puts the process and what it has started so far into a job object, and all that these start from
// then on belongs to it too. When the helper ends, Windows ends them. That also happens when the tests themselves are
// killed.
// Elsewhere: every process of the run has the temporary home folder of the run in its environment.

// Taken from the module now, so that a test that replaces `spawn` for Claude Code does not change this one.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const windowsPowerShell = () =>
  path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

// PowerShell: the processes that those in $open started, without those that are in it. $open has them by ID. Windows
// keeps the ID of a parent that has ended and can give it to another process, so a child is never older than its parent.
const SELECT_NEW = `
function Select-New($all, $open) {
  $all | Where-Object {
    $open.ContainsKey([int]$_.ParentProcessId) -and -not $open.ContainsKey([int]$_.ProcessId) -and
      $_.CreationDate -ge $open[[int]$_.ParentProcessId].CreationDate }
}
`;

// 9 and the size are those of JOBOBJECT_EXTENDED_LIMIT_INFORMATION. At 16 it has the flags, and 0x2000 ends the
// processes of the job when its last handle is closed.
const jobScript = (pid) => `
$ErrorActionPreference = 'Stop'
Add-Type -Name Jobs -Namespace UxTest -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern IntPtr CreateJobObject(IntPtr security, string name);
[DllImport("kernel32.dll")] public static extern bool SetInformationJobObject(IntPtr job, int kind, IntPtr info, uint size);
[DllImport("kernel32.dll")] public static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
'@
$size = if ([IntPtr]::Size -eq 8) { 144 } else { 112 }
$info = [Runtime.InteropServices.Marshal]::AllocHGlobal($size)
for ($i = 0; $i -lt $size; $i++) { [Runtime.InteropServices.Marshal]::WriteByte($info, $i, 0) }
[Runtime.InteropServices.Marshal]::WriteInt32($info, 16, 0x2000)
$job = [UxTest.Jobs]::CreateJobObject([IntPtr]::Zero, $null)
if (-not [UxTest.Jobs]::SetInformationJobObject($job, 9, $info, $size)) { throw 'The job could not be set up' }
# While a handle is open, nobody else can get the ID. Before that, the process can have ended and another one can have it.
function Open-Same($item) {
  $process = Get-Process -Id $item.ProcessId -ErrorAction Stop
  $null = $process.Handle
  if ([Math]::Abs(($process.StartTime - $item.CreationDate).TotalMilliseconds) -gt 100) { throw 'Another process has the ID now' }
  $process
}
$root = Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}'
if ($null -eq $root) { throw 'The process had ended already' }
if ($root.ParentProcessId -ne ${process.pid}) { throw 'The process is not one that these tests started' }
$processes = @(Open-Same $root) # Kept, so that the handles stay open.
$open = @{ [int]$root.ProcessId = $root }
if (-not [UxTest.Jobs]::AssignProcessToJobObject($job, $processes[0].Handle)) { throw 'The process could not be added to the job' }
${SELECT_NEW}
# What it had started before that. Again until nothing is new, because these can start others in the meantime.
for ($round = 0; $round -lt 10; $round++) {
  $new = @(Select-New (Get-CimInstance Win32_Process) $open)
  if (-not $new) { break }
  foreach ($item in $new) {
    try {
      $process = Open-Same $item
      $null = [UxTest.Jobs]::AssignProcessToJobObject($job, $process.Handle)
      $processes += $process
      $open[[int]$item.ProcessId] = $item
    } catch { } # It has ended by itself.
  }
}
'ready'
[Console]::In.ReadLine() | Out-Null
`;

function createJob(pid) {
  const helper = spawn(windowsPowerShell(), ['-NoProfile', '-NonInteractive', '-Command', jobScript(pid)], { windowsHide: true });
  let errors = '';
  helper.stderr.setEncoding('utf8').on('data', (text) => { errors += text; });
  helper.stdin.on('error', () => {}); // It has ended already.
  const ended = new Promise((resolve) => helper.on('close', resolve).on('error', (error) => { errors += error.message; resolve(); }));
  let isReady = false;
  const ready = new Promise((resolve) => helper.stdout.once('data', () => { isReady = true; resolve(); }));
  // Without the job the run is still good, but its shell commands can outlive it.
  const failed = ended.then(() => { if (!isReady) console.warn(`Shell commands may go on after this run: ${errors}`); });
  return {
    ready: Promise.race([ready, failed]),
    close: () => {
      helper.stdin.end('\n');
      return ended;
    },
  };
}

/** The processes with this text in their environment. */
function processesWith(text) {
  if (process.platform === 'linux') {
    return fs.readdirSync('/proc').filter((name) => /^\d+$/.test(name)).filter((pid) => {
      try {
        return fs.readFileSync(`/proc/${pid}/environ`, 'utf8').includes(text);
      } catch {
        return false; // It has ended, or it belongs to somebody else.
      }
    }).map(Number);
  }
  const { stdout } = spawnSync('ps', ['-A', '-E', '-ww', '-o', 'pid=,command='], { encoding: 'utf8', maxBuffer: 1e8 });
  return (stdout || '').split('\n').filter((line) => line.includes(text)).map((line) => Number.parseInt(line, 10));
}

function killAllWith(text) {
  // Again, because a process can start another one while this looks.
  for (let round = 0; round < 5; round += 1) {
    const found = processesWith(text).filter((pid) => pid !== process.pid);
    if (!found.length) return;
    for (const pid of found) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch { /* It has ended by itself. */ }
    }
  }
}

/**
 * `ready` is fulfilled when all that the process starts from then on will end with `close`. `home` is the
 * temporary home folder of the run, which no other process has in its environment.
 */
function createScope(pid, home) {
  if (process.platform === 'win32') return createJob(pid);
  return { ready: Promise.resolve(), close: async () => killAllWith(home) };
}

module.exports = { SELECT_NEW, createScope, windowsPowerShell };
