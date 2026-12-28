'use strict';

// Decides whether a typed prompt asks for UX work. It runs on every prompt in every
// project and only a high-confidence route is shown, so it prefers silence to a guess.

const words = (alternatives) => new RegExp(`\\b(?:${alternatives})\\b`, 'i');

const SILENT = /^\s*\/|<task-notification>|<agent-message|<cross-session-message/;

// Enough to find the request; keeps the cost flat when someone pastes a huge log.
const MAX_LENGTH = 4000;

const UI_NOUN =
  '(?:pages?|screens?|modals?|dialogs?|forms?(?! of\\b)|buttons?|header|footer|sidebar|navbar|navigation|menus?|' +
  'dashboard|toggle|dropdown|tooltip|wizard|layout|empty state|admin panel|UI|UX|interface|' +
  'onboarding|(?:checkout|signup|sign-up|login) flow)';

// Words that say the request is about code, data or operations. Any one of them
// keeps the confidence low, even when the prompt also names a page or a form.
const TECHNICAL = words(
  'api|endpoints?|database|schema|sql|quer(?:y|ies)|migration|tests?|CI|pipeline|deploy\\w*|server|' +
    'backend|microservice|docker\\w*|kubernetes|terraform|grafana|metrics|logs?|logging|cron|queue|cach\\w+|' +
    'memory|performance|slow|latency|bug|errors?|exception|crash\\w*|fail(?:s|ed|ing|ure)?|throws?|' +
    '[45]\\d\\d|timeout|dependenc(?:y|ies)|librar(?:y|ies)|package\\.json|npm|imports?|bundle|git|merge|' +
    'commits?|refactor\\w*|script|param(?:eter)?s?|the build|http|webhooks?|handlers?|responses?|' +
    'pars(?:e|es|er|ers|ing)|csv|json|yaml|e2e|playwright|cypress|selenium|page objects?|backups?'
);

const REVIEW = words("review|audit|critique|evaluat(?:e|ion)|assess(?:ment)?|feedback|what(?:'s|s| is) wrong");
const UX_TERM = words('UX|UI|usability|accessibility|a11y|user experience|heuristic');
const LOOKS = words('design|look(?:s|ing)?|layout');

const APP = '(?:web ?app|app|ap+lication|website|web ?site|product)';
const NEW_PRODUCT = [
  words(`(?:build|make|create|design|desgin|start) (?:me )?(?:a|an) (?:[\\w-]+ ){0,3}?${APP}`),
  words(`idea for (?:a|an) (?:[\\w-]+ ){0,3}?${APP}`),
];
const NAMES_APP = words(APP);
const FROM_NOTHING = words('from scratch|from zero|brand new|new project|nothing exists');

const REWORK = words(
  `(?:redesign|revamp|rework|restyle|reorgani[sz]e|modernize|declutter|clean up)\\b[^.?!\\n]{0,60}?\\b${UI_NOUN}`
);
const LOOK_BETTER = words(`${UI_NOUN} (?:[\\w-]+ ){0,2}?look (?:better|nicer|cleaner|modern)`);
const COMPLAINT = words('mess|cluttered|ugly|confusing|clunky|outdated|dated|terrible|hard to (?:use|find)');

// "need", "want" and "like" only count before an article: "looks like the page" asks for nothing.
const ADD = words(
  `(?:add|build|implement|create|(?:need|want|'d like|would like) (?:a|an)) (?:[\\w'-]+ ){0,4}?${UI_NOUN}`
);

const HAS_UI_NOUN = words(UI_NOUN);

function workflow(text) {
  const namesUi = HAS_UI_NOUN.test(text);
  if (REVIEW.test(text) && (UX_TERM.test(text) || (namesUi && LOOKS.test(text)))) return 'audit';

  const newProduct = NEW_PRODUCT.some((pattern) => pattern.test(text));
  if (newProduct || (FROM_NOTHING.test(text) && NAMES_APP.test(text))) return 'greenfield';

  if (REWORK.test(text) || LOOK_BETTER.test(text) || (namesUi && COMPLAINT.test(text))) return 'redesign';
  if (ADD.test(text)) return 'feature';
  return 'none';
}

function routePrompt(text) {
  if (typeof text !== 'string' || SILENT.test(text)) return { route: 'none', confidence: 'low' };
  const request = text.slice(0, MAX_LENGTH).replace(/’/g, "'");
  const route = workflow(request);
  const confidence = route !== 'none' && !TECHNICAL.test(request) ? 'high' : 'low';
  return { route, confidence };
}

module.exports = { routePrompt };
