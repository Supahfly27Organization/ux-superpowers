'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PROJECT, featureDir, featureSlugs, loadFeature, loadProject } = require('./artifacts.cjs');
const { fileKeys, globsBehind, layout, uxCommand } = require('./paths.cjs');
const { misuse, readFolder } = require('./support.cjs');

const DOCS = 'docs/ux-superpowers';
const MAX_OUTPUT = 256 * 1024 * 1024;

const docsFolder = (owner) => (owner === PROJECT ? `${DOCS}/project` : `${DOCS}/features/${owner}`);

// ---- Git

/** Runs git without a shell and returns its output as bytes. */
function git(root, args, input) {
  try {
    return execFileSync('git', args, { cwd: root, input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: MAX_OUTPUT });
  } catch (error) {
    if (error.code === 'ENOENT') throw misuse('git is not installed, or not on the PATH, so the change cannot be read');
    if (error.code === 'ENOBUFS') throw misuse('git returned more than the check can hold. Check a smaller change');
    throw error;
  }
}

/** The misuse for a git command that failed, unless git() has explained it already. */
function explain(error, otherwise) {
  if (error.exitCode) return error;
  return misuse(otherwise(String(error.stderr || error.message).trim().split('\n')[0]));
}

const needsHistory = (why) =>
  misuse(`${why}\nIn CI, check out with fetch-depth: 0. Next: ${uxCommand('check --base <ref>')}`);

/** The commit that the branch started from, and where in the repository the project is. */
function findMergeBase(root, base) {
  if (base.startsWith('-')) throw misuse(`--base "${base}" may not start with "-"`);
  let answer;
  try {
    answer = git(root, ['rev-parse', '--is-shallow-repository', '--show-prefix']).toString().split('\n');
  } catch (error) {
    throw explain(error, (reason) => `git cannot read a repository in ${root}: ${reason}`);
  }
  const [shallow, prefix] = answer;
  if (shallow === 'true') throw needsHistory('This is a shallow clone, so the changes of the branch cannot be told apart.');
  try {
    return { commit: git(root, ['merge-base', base, 'HEAD']).toString().trim(), prefix };
  } catch (error) {
    if (error.exitCode) throw error;
    throw needsHistory(`git finds no merge base of "${base}" and HEAD: the base is unknown or its history is missing.`);
  }
}

/** The fields of `git diff --name-status -z` below the root. */
function diff(root, commit, ...options) {
  const args = ['diff', '--name-status', '--relative', '--ignore-submodules=none', '-z', ...options, commit, 'HEAD', '--'];
  try {
    return git(root, args).toString().split('\0').slice(0, -1);
  } catch (error) {
    throw explain(error, (reason) => `git cannot compare ${commit} with HEAD: ${reason}`);
  }
}

/** The changed paths, without rename detection, and the old and new path of every renamed file. */
function readChanges(root, commit) {
  const plain = diff(root, commit, '--no-renames');
  const changed = Array.from({ length: plain.length / 2 }, (_, i) => ({ status: plain[2 * i], path: plain[2 * i + 1] }));
  // Without both a path that went and one that came, nothing can have been renamed.
  const has = (status) => changed.some((item) => item.status === status);
  const moved = has('A') && has('D') ? diff(root, commit, '--find-renames', '--diff-filter=R') : [];
  return {
    changed,
    renamed: new Map(Array.from({ length: moved.length / 3 }, (_, i) => [moved[3 * i + 1], moved[3 * i + 2]])),
  };
}

/** The files of the project folder at the commit, as path and object ID. */
function listTree(root, commit) {
  const entries = git(root, ['ls-tree', '-r', '-z', commit]).toString().split('\0').slice(0, -1);
  return new Map(entries.map((entry) => {
    const tab = entry.indexOf('\t');
    const [, type, id] = entry.slice(0, tab).split(' ');
    return type === 'blob' ? [entry.slice(tab + 1), id] : [null, id];
  }));
}

/** The content of many objects, read by one git process. */
function readBlobs(root, ids) {
  if (!ids.length) return [];
  const output = git(root, ['cat-file', '--batch'], ids.join('\n'));
  let at = 0;
  return ids.map(() => {
    const end = output.indexOf('\n', at);
    const size = Number(output.subarray(at, end).toString().split(' ')[2]);
    const content = output.subarray(end + 1, end + 1 + size);
    at = end + 2 + size;
    return content;
  });
}

// ---- The project as it was

/** Writes the named files of the commit below `folder`. Each entry is [path there, object ID]. */
function extract(root, folder, entries) {
  const contents = readBlobs(root, entries.map(([, id]) => id));
  entries.forEach(([file], i) => {
    const target = path.join(folder, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents[i]);
  });
}

const owners = (folder) => [PROJECT, ...featureSlugs(folder)];

function nodesOf(folder, owner) {
  const isProject = owner === PROJECT;
  const { nodes, feature } = isProject ? loadProject(folder) : loadFeature(folder, owner);
  const own = [...nodes.values()].filter((node) => node.scope === (isProject ? 'project' : 'feature'));
  return { feature, own };
}

/** The objects of a list in a file that may hold anything. */
const objectsIn = (value) => (Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : []);
const filesOf = (node) => (Array.isArray(node.files) ? node.files : []);

/** The files that nodes are hashed from: documents and prototype files, wherever they are. */
function referencedFiles(folder) {
  const lists = owners(folder).flatMap((owner) => {
    const dir = owner === PROJECT ? layout(folder).project : featureDir(folder, owner);
    let names = [];
    try {
      names = fs.readdirSync(dir).filter((name) => name.endsWith('.json'));
    } catch {
      return [];
    }
    return names.map((name) => {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8').replace(/^\uFEFF/, ''));
        return [...objectsIn(data?.documents).map((item) => item.path), ...objectsIn(data?.nodes).flatMap(filesOf)];
      } catch {
        return []; // It is not a valid artifact, so it holds no node.
      }
    });
  });
  return lists.flat().filter((file) => typeof file === 'string').map((file) => path.posix.normalize(file));
}

/** Replaces old paths by new ones in the file lists of every artifact below `folder`. */
function applyRenames(folder, renamed) {
  if (!fs.existsSync(path.join(folder, DOCS))) return; // The project is new in this change.
  const files = fs.readdirSync(path.join(folder, DOCS), { recursive: true })
    .filter((name) => name.endsWith('.json'))
    .map((name) => path.join(folder, DOCS, name));
  const rename = (file) => renamed.get(path.posix.normalize(String(file))) ?? file;
  for (const file of files) {
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      continue;
    }
    // Another file, such as one of a design that came back, is content that a prototype can list. It stays as it is.
    if (!Array.isArray(data?.documents) && !Array.isArray(data?.nodes)) continue;
    for (const document of objectsIn(data?.documents)) document.path = rename(document.path);
    for (const node of objectsIn(data?.nodes)) if (filesOf(node).length) node.files = node.files.map(rename);
    fs.writeFileSync(file, JSON.stringify(data));
  }
}

/**
 * Every node that had an approval of its content at the commit. `moved` is its hash with the renames
 * of the change applied to its file lists, so that a rename alone does not count as an edit.
 */
function approvedNodes(folder) {
  return owners(folder).flatMap((owner) => {
    const decisions = decisionsOf(folder, owner);
    const isApproved = ({ id, own }) => decisions.some(({ covers }) => covers[id]?.own === own);
    return nodesOf(folder, owner).own.filter(isApproved)
      .map(({ id, own, file }) => ({ owner, id, own, moved: own, file }));
  });
}

/** The paths of the files that were valid records at the commit. */
function validRecords(folder) {
  return new Set(owners(folder).flatMap((owner) => ['decisions', 'evidence', 'findings'].flatMap((name) =>
    readFolder(folder, owner, name).map(({ file }) => `${docsFolder(owner)}/${name}/${file}`))));
}

const decisionsOf = (folder, owner) =>
  readFolder(folder, owner, 'decisions').map(({ data }) => data).filter((data) => data.decision === 'approve');

/** The path keys of listed files, in the project itself and not in the temporary folder. */
const keysOf = (root, files) => new Set(files.flatMap((file) => fileKeys(root, file)));

/** The approved component contracts of the project, with the files they listed. */
function sharedClaims(root, folder) {
  const decisions = decisionsOf(folder, PROJECT);
  return nodesOf(folder, PROJECT).own
    .filter((node) => node.kind === 'PCMP' && decisions.some(({ covers }) => Object.hasOwn(covers, node.id)))
    .map((node) => ({ id: node.id, files: keysOf(root, node.data.files ?? []) }));
}

/**
 * What a feature claimed: its sources, as written and as globs behind links, and the path keys of the
 * files of its components. changeType is null if unreadable.
 * A feature that was never approved has nothing to lose.
 */
function claimsOf(root, folder, slug) {
  const { feature, nodes } = loadFeature(folder, slug);
  const files = [...nodes.values()]
    .filter((node) => node.kind === 'PCMP' && node.scope === 'feature')
    .flatMap((node) => node.data.files ?? []);
  const isApproved = decisionsOf(folder, slug).length > 0;
  const sources = feature?.sources ?? [];
  const globs = sources.flatMap((glob) => globsBehind(root, glob));
  return { changeType: feature?.changeType ?? null, isApproved, sources, globs, files: keysOf(root, files) };
}

/**
 * What the project held at the merge base: its valid records, its approved nodes and what each of
 * its features and shared components claimed. The files are written to a temporary folder and read like any project.
 */
function readBase(root, commit, renamed) {
  const tree = listTree(root, commit);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ux-base-'));
  try {
    const docs = [...tree].filter(([file]) => file?.startsWith(`${DOCS}/`));
    extract(root, folder, docs);
    const referenced = [...new Set(referencedFiles(folder))].filter((file) => tree.has(file));
    extract(root, folder, referenced.map((file) => [file, tree.get(file)]));

    const features = new Map(featureSlugs(folder).map((slug) => [slug, claimsOf(root, folder, slug)]));
    const shared = sharedClaims(root, folder);
    const records = validRecords(folder);
    const approved = approvedNodes(folder);
    if (renamed.size) {
      extract(root, folder, referenced.filter((file) => renamed.has(file))
        .map((file) => [renamed.get(file), tree.get(file)]));
      applyRenames(folder, renamed);
      const moved = new Map(owners(folder).flatMap((owner) =>
        nodesOf(folder, owner).own.map(({ id, own }) => [`${owner} ${id}`, own])));
      for (const node of approved) node.moved = moved.get(`${node.owner} ${node.id}`) ?? node.own;
    }
    return { records, approved, features, shared };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** Everything the check needs from git: the change below the root and the project before it. */
function compareWithBase(root, base) {
  const { commit, prefix } = findMergeBase(root, base);
  const { changed, renamed } = readChanges(root, commit);
  // Submodules have no name here.
  const files = [...listTree(root, 'HEAD').keys()].filter(Boolean);
  return { prefix, files, changed, renamed, before: readBase(root, commit, renamed) };
}

module.exports = { compareWithBase, docsFolder };
