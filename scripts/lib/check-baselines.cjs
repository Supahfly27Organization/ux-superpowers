'use strict';

const path = require('node:path');
const { hashProjectFile } = require('./artifacts.cjs');
const { isBaseline } = require('./baselines.cjs');
const { isFailedSince } = require('./check-ui.cjs');
const { DESIGNED, isSettled, typeOf } = require('./gates.cjs');
const { docsFolder } = require('./merge-base.cjs');
const { matchGlob, uxCommand } = require('./paths.cjs');
const { readFolder } = require('./support.cjs');

const PROTOTYPES = ['PROTO', 'prototype'];

const isPass = ({ check, verdict }) => check === 'ux-verification' && verdict === 'pass';

/** The designed features, with their evidence and what a reviewer compares pictures with. `isOld`: the record was there before this change. */
function designedFeatures(root, { before }, head) {
  return [...head.features].filter(([, { changeType }]) => DESIGNED.includes(changeType)).map(([slug, { globs, nodes }]) => {
    const records = readFolder(root, slug, 'evidence')
      .map(({ file, data }) => ({ data, isOld: before.records.has(`${docsFolder(slug)}/evidence/${file}`) }));
    return {
      slug, globs, records, evidence: records.map(({ data }) => data),
      prototypes: [...nodes.values()].filter((node) => node.scope === 'feature' && PROTOTYPES.includes(typeOf(node))),
    };
  });
}

// ---- Whose picture it is

const claims = ({ globs }, file) => globs.some((glob) => matchGlob(file, glob));

/** The features that had compared exactly this picture before the change. No other one can approve a new version of it. */
const formerOwners = (file, designed) => designed.filter(({ records }) =>
  records.some(({ data, isOld }) => isOld && isPass(data) && Object.hasOwn(data.sources, file)));

/** The features whose evidence names pictures in the folder of this one, or that claim it in their sources. */
function nearOwners(file, designed) {
  const folder = path.posix.dirname(file);
  const isNear = ({ sources }) => Object.keys(sources).some((other) => isBaseline(other) && path.posix.dirname(other) === folder);
  return designed.filter((feature) => feature.evidence.some(isNear) || claims(feature, file));
}

/** The removed pictures that an added one replaces under another name: git sees a move, the name is the same, or its test file moved. */
function replacedBy(file, removed, renamed) {
  const testOf = (picture) => path.posix.dirname(picture).replace(/-snapshots$/, '');
  return removed.filter((old) => renamed.get(old) === file || path.posix.basename(old) === path.posix.basename(file)
    || (renamed.has(testOf(old)) && renamed.get(testOf(old)) === testOf(file)));
}

/**
 * The features that have to compare the picture. `isGuess` is true when all that speaks for them is that this change also
 * removes a picture of theirs.
 */
function ownersOf({ path: file, status }, { removed, renamed }, designed) {
  const former = (files) => designed.filter((feature) => files.some((one) => formerOwners(one, [feature]).length));
  const moved = status === 'A' ? removed.filter((old) => renamed.get(old) === file) : [];
  const sure = [() => former([file, ...moved]), () => nearOwners(file, designed),
    () => (status === 'A' ? former(replacedBy(file, removed, renamed)) : [])];
  for (const find of sure) {
    const owners = find();
    if (owners.length) return { owners, isGuess: false };
  }
  return { owners: status === 'A' ? former(removed) : [], isGuess: true };
}

// ---- Whether it was compared

/**
 * True when a reviewer has compared exactly this picture with the prototype as it is approved now, and has not found a fault since. The
 * evidence is the only sign of that: whoever changes a picture can also write into any other file that it is fine. `names` are the
 * paths under which the picture may be recorded.
 */
function isCompared(root, file, names, { slug, prototypes, evidence }, head) {
  const hash = hashProjectFile(root, file);
  return isSettled(head.status(slug).checkpoints.design) && evidence.some((record) => isPass(record) && !isFailedSince(record, evidence)
    && names.some((name) => record.sources[name] === hash) && prototypes.every(({ id, own }) => record.covers[id] === own));
}

const changedMessage = (file, slug) =>
  `${file}: the visual tests compare with this picture, and no reviewer has compared it as it is now with the approved prototype of `
    + `${slug}. Run ux-verification for ${slug} again and name the picture with --source. Next: ${uxCommand(`status ${slug}`)}`;

const newMessage = (file, slug) =>
  `${file}: the visual tests compare with this picture, and no reviewer has compared it with the approved prototype yet. `
    + `ux-verification of ${slug} has to name it with --source. Next: ${uxCommand(`status ${slug}`)}`;

/**
 * The pictures that features claim whose verification passes in this change, and that no passing record names as they are now. They
 * may have come in an earlier change, when the feature was not verified yet, so the diff does not show them.
 */
function unnamedPictures(root, files, designed) {
  const verifiedNow = designed.filter(({ records }) => records.some(({ data, isOld }) => !isOld && isPass(data)));
  if (!verifiedNow.length) return [];
  const passes = designed.flatMap(({ evidence }) => evidence.filter(isPass));
  return files.filter(isBaseline).flatMap((file) => {
    const owner = verifiedNow.find((feature) => claims(feature, file));
    if (!owner) return [];
    const hash = hashProjectFile(root, file);
    return passes.some(({ sources }) => sources[file] === hash) ? [] : [{ file, slug: owner.slug }];
  });
}

/**
 * A picture that visual tests compare with is part of the approved design. When it changes, the tests pass again whatever it shows, so
 * a reviewer has to compare it with the prototype. Until a feature has been verified for the first time, no picture of it was approved
 * and nothing can be replaced: that is a warning. Pictures that no designed feature has recorded or claims are left alone.
 */
function checkBaselines(root, change, head) {
  const { changed, renamed, files } = change;
  const result = { errors: [], warnings: [] };
  const pictures = changed.filter(({ path: file }) => isBaseline(file));
  const hasNewEvidence = changed.some(({ path: file, status }) => status === 'A' && file.includes('/evidence/'));
  if (!pictures.length && !hasNewEvidence) return result;

  const designed = designedFeatures(root, change, head);
  const removed = pictures.filter(({ status }) => status === 'D').map(({ path: file }) => file);
  const present = pictures.filter(({ status }) => status !== 'D');
  for (const picture of present) {
    const { path: file, status } = picture;
    const { owners, isGuess } = ownersOf(picture, { removed, renamed }, designed);
    // A picture that only moved, with its test or its folder, was compared under its old path.
    const names = [file, ...(status === 'A' ? removed.filter((old) => path.posix.basename(old) === path.posix.basename(file)) : [])];
    if (!owners.length || owners.some((owner) => isCompared(root, file, names, owner, head))) continue;
    // Whether it ever passed, not whether it is verified now: a changed picture makes its own evidence out of date.
    const verified = owners.find(({ evidence }) => evidence.some(isPass));
    if (verified && !isGuess) result.errors.push(changedMessage(file, verified.slug));
    else result.warnings.push(newMessage(file, (verified ?? owners[0]).slug));
  }
  const judged = new Set(present.map(({ path: file }) => file));
  result.warnings.push(...unnamedPictures(root, files.filter((file) => !judged.has(file)), designed)
    .map(({ file, slug }) => newMessage(file, slug)));
  return result;
}

module.exports = { checkBaselines };
