#!/bin/bash
# run.sh <work-dir> <tag> <scenario.mjs> <prompt> [claude args...]
# Runs the installed Claude Code against a scripted model on localhost, with a dummy key and its own config folder.
set -u
here=$(cd "$(dirname "$0")" && (pwd -W 2>/dev/null || pwd))
mkdir -p "$1/project" "$1/cfg" "$1/out"; w=$(cd "$1" && (pwd -W 2>/dev/null || pwd)); tag=$2; scen=$(realpath "$3"); shift 3
command -v cygpath >/dev/null && scen=$(cygpath -m "$scen")
port=$((20000+RANDOM%20000))
node "$here/mock.mjs" $port "$scen" "$w/out/$tag.req.jsonl" > "$w/out/$tag.mock" 2>&1 & mp=$!
until grep -qx up "$w/out/$tag.mock"; do kill -0 $mp 2>/dev/null || { cat "$w/out/$tag.mock"; exit 9; }; sleep 0.1; done
cd "$w/project"
env -u CLAUDE_CODE_CHILD_SESSION -u CLAUDE_CODE_SESSION_ID -u CLAUDE_PID -u CLAUDE_EFFORT -u CLAUDE_CODE_MESSAGING_SOCKET \
 -u CLAUDE_CODE_MESSAGING_TOKEN -u CLAUDE_CODE_BRIDGE_SESSION_ID -u CLAUDECODE -u CLAUDE_CODE_CHILD_NOTES_DIR \
 -u CLAUDE_CODE_ENTRYPOINT -u CLAUDE_CODE_SESSION_ATTENDED \
 CLAUDE_CONFIG_DIR="$w/cfg" ANTHROPIC_API_KEY=dummy-local-mock ANTHROPIC_BASE_URL=http://127.0.0.1:$port \
 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 \
 timeout "${TMO:-45}" claude -p "$@" --setting-sources project --strict-mcp-config --output-format stream-json --verbose \
 --include-hook-events --debug-file "$w/out/$tag.debug" > "$w/out/$tag.jsonl" 2> "$w/out/$tag.err" < /dev/null
code=$?; kill $mp; echo "exit $code"; exit $code
