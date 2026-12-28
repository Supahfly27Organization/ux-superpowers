'use strict';

const { deriveFeature, deriveProject } = require('../lib/derive.cjs');
const { featureNames } = require('../lib/events.cjs');
const { openCriticalFindings } = require('../lib/gates.cjs');
const { sha256 } = require('../lib/hash.cjs');
const { readRecords } = require('../lib/records.cjs');
const { pendingRequests, recordDir } = require('../lib/requests.cjs');
const { isOpen } = require('./shared.cjs');
const findingSchema = require('../../schemas/finding.schema.json');

/** Everything that is under way in the project, for the hooks that carry it over to a new context. */
function readOverview(root, now) {
  const project = deriveProject(root, { now });
  const features = featureNames(root).map((name) => deriveFeature(root, name, { now }));
  const findingsOf = ({ feature }) =>
    openCriticalFindings(readRecords(recordDir(root, feature, 'findings'), findingSchema).records.map(({ data }) => data));
  return {
    project,
    inProgress: features.filter(({ checkpoints, owed }) => owed.length || Object.values(checkpoints).some(isOpen)),
    findings: features.flatMap(findingsOf),
    pending: pendingRequests(root, { now }),
    // A file of the project is invalid for every feature, so it is listed once.
    invalid: [...new Set([project, ...features].flatMap(({ invalid }) => invalid.map(({ file, message }) => `${file}: ${message}`)))],
    digest: sha256([project, ...features].map(({ digest }) => digest).join()).slice(0, 12),
  };
}

module.exports = { readOverview };
