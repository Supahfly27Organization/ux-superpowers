'use strict';

const path = require('node:path');
const { hashProjectFile } = require('./artifacts.cjs');
const { isBaseline } = require('./baselines.cjs');
const { DESIGNED, isSettled } = require('./gates.cjs');
const { matchGlob, uxCommand } = require('./paths.cjs');
const { readFolder } = require('./support.cjs');

/** The designed features whose evidence names pictures in the folder of this one, or that claim it in their sources. */
function ownersOf(file, designed) {
  const folder = path.posix.dirname(file);
  const isNear = ({ sources }) => Object.keys(sources).some((other) => isBaseline(other) && path.posix.dirname(other) === folder);
  return designed.filter(({ globs, evidence }) => evidence.some(isNear) || globs.some((glob) => matchGlob(file, glob)));
}

/**
 * True when a reviewer has compared exactly this picture with the prototype as it is approved now. The evidence is the only sign of
 * that: whoever changes a picture can also write into any other file that it is fine.
 */
function isCompared(root, file, { slug, prototypes, evidence }, head) {
  const hash = hashProjectFile(root, file);
  return isSettled(head.status(slug).checkpoints.design) && evidence.some(({ check, verdict, sources, covers }) =>
    check === 'ux-verification' && verdict === 'pass' && sources[file] === hash && prototypes.every(({ id, own }) => covers[id] === own));
}

/**
 * A picture that visual tests compare with is part of the approved design. When it changes, the tests pass again whatever it shows, so
 * a reviewer has to compare it with the prototype. Pictures that no designed feature has recorded or claims are left alone.
 */
function checkBaselines(root, { changed }, head) {
  const pictures = changed.filter(({ path: file, status }) => status !== 'D' && isBaseline(file)).map(({ path: file }) => file);
  if (!pictures.length) return [];
  const designed = [...head.features].filter(([, { changeType }]) => DESIGNED.includes(changeType)).map(([slug, { globs, nodes }]) => ({
    slug, globs, evidence: readFolder(root, slug, 'evidence').map(({ data }) => data),
    prototypes: [...nodes.values()].filter(({ kind, scope }) => kind === 'PROTO' && scope === 'feature'),
  }));
  return pictures.flatMap((file) => {
    const owners = ownersOf(file, designed);
    if (!owners.length || owners.some((owner) => isCompared(root, file, owner, head))) return [];
    const [{ slug }] = owners;
    return [`${file}: the visual tests compare with this picture, and no reviewer has compared it as it is now with the approved prototype of `
      + `${slug}. Run ux-verification for ${slug} again and name the picture with --source. Next: ${uxCommand(`status ${slug}`)}`];
  });
}

module.exports = { checkBaselines };
