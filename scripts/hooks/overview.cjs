'use strict';

const { featureSlugs } = require('../lib/artifacts.cjs');
const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { openCriticalFindings } = require('../lib/gates.cjs');
const { sha256 } = require('../lib/hash.cjs');
const { readPending } = require('../lib/requests.cjs');
const { readFolder } = require('../lib/support.cjs');
const { isOpen } = require('./shared.cjs');

/** The features, and what is wrong with their folder. Nothing may keep the rest from being told. */
function readNames(root) {
  try {
    return { names: featureSlugs(root), problems: [] };
  } catch (error) {
    if (!error.isUnreadable) throw error;
    return { names: [], problems: [error.problem] };
  }
}

/** Everything that is under way in the project, for the hooks that carry it over to a new context. */
function readOverview(root, now) {
  const project = deriveProject(root, { now });
  const { names, problems } = readNames(root);
  const features = names.map((name) => deriveFeature(root, name, { now }));
  const { pending, problem } = readPending(root, { now });
  const findingsOf = ({ feature }) => openCriticalFindings(readFolder(root, feature, 'findings').map(({ data }) => data));
  return {
    project,
    inProgress: features.filter(({ checkpoints, owed }) => owed.length || Object.values(checkpoints).some(isOpen)),
    findings: features.flatMap(findingsOf),
    pending,
    // A file of the project is invalid for every feature, so it is listed once.
    invalid: [...new Map([{ invalid: problems }, project, ...features, { invalid: problem ? [problem] : [] }].flatMap(({ invalid }) => invalid)
      .map((problem) => [`${problem.file}: ${problem.message}`, problem])).values()],
    digest: sha256([project, ...features].map(({ digest }) => digest).join()).slice(0, 12),
  };
}

module.exports = { readOverview };
