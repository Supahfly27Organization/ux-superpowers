'use strict';

// What the tests of the derived status share.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { deriveFeature } = require('../scripts/lib/derive.cjs');
const { makeFeature, makeApprovedFeature, makeNode, nodesFile } = require('./helpers.cjs');

const NOW = new Date('2026-12-28T12:00:00Z');
const LATER = '2027-01-31T00:00:00Z';
const CONFIG = 'docs/ux-superpowers/config.json';

/** A valid exception for an emergency. */
const exception = { decision: 'exception', reason: 'Payments are down', expires: '2026-12-29T00:00:00Z', covers: {} };

/** Adds `derive`, `checkpoint` and `byStatus` to a feature from the helpers. */
function observe(t, feature) {
  t.after(feature.cleanup);
  const derive = (now = NOW, slug = feature.slug) => deriveFeature(feature.root, slug, { now });
  const checkpoint = (name, now) => derive(now).checkpoints[name];
  const byStatus = (label) =>
    Object.entries(derive().nodes).filter(([, status]) => status === label).map(([id]) => id).sort();
  return { ...feature, derive, checkpoint, byStatus };
}
const setup = (t, options) => observe(t, makeFeature(options));
const approved = (t, options) => observe(t, makeApprovedFeature(options));

const statuses = (status) => Object.fromEntries(Object.entries(status.checkpoints).map(([name, c]) => [name, c.status]));
const has = (list, ...patterns) =>
  assert.ok(list.some((entry) => patterns.every((p) => p.test(entry))), `${patterns} not in ${JSON.stringify(list, null, 1)}`);

/** The two chains of the worked example, all approved, sharing one project button. */
function twoChains(t) {
  const feature = setup(t);
  const { write, dir, root, decide } = feature;
  const chain = (name) => {
    const [req, us, flow, scr, ac] = ['REQ', 'US', 'FLOW', 'SCR', 'AC'].map((kind) => `${kind}-${name}-aaaa`);
    return [
      makeNode(req), makeNode(us, [req]), makeNode(flow, [us]), makeNode(scr, [flow, 'CMP-button-aaaa']),
      makeNode(ac, [req, scr]),
    ];
  };
  for (const name of ['requirements', 'design', 'handoff']) fs.rmSync(path.join(root, dir, `${name}.json`));
  write(`${dir}/screens.json`, nodesFile(...chain('pay'), ...chain('addr')));
  for (const [owner, name] of [['project', 'foundation'], ['checkout', 'structure'], ['checkout', 'handoff']]) {
    decide(owner, name);
  }
  return feature;
}

module.exports = {
  NOW, LATER, CONFIG, exception, observe, setup, approved, statuses, has, twoChains,
};
