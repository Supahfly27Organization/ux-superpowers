'use strict';

// Spots clearly worded requests for UX work and stays silent otherwise, on purpose.
// It matches keywords, so even clearly worded requests are often missed: 11 of 30 on unseen
// prompts, and 8 of 100 with indirect wording, with 1 false alarm in 170 non-UX prompts
// (measured on this version). It runs on every
// prompt in every project and only a high-confidence route is shown: a false alarm
// costs more than a miss, so do not widen these patterns to catch more.
// Known false alarms, left alone: "add a section to my essay", "add a footer to the email template".

const words = (alternatives) => new RegExp(`\\b(?:${alternatives})\\b`, 'i');

const SILENT = /^\s*\/|<task-notification>|<agent-message|<cross-session-message/;

// Text after this many characters is ignored, both as a request and as a technical sign.
// It keeps the cost flat when someone pastes a huge log.
const MAX_LENGTH = 4000;

// ---- What the prompt talks about ----

const UI_NOUN =
  '(?:pages?|screens?|modals?|dialogs?|forms?(?! of\\b)|buttons?|header|footer|sidebar|navbar|navigation|menus?|' +
  '(?:top|tool|search|menu|tab) ?bar|tabs?|sections?|cards?|charts?|banner|dashboard|toggles?|dark mode|' +
  'dropdown|tooltip|wizard|layout|empty state|admin panel|UI|UX|interface|onboarding|' +
  '(?:checkout|signup|sign-up|login|booking) flow)';
const HAS_UI_NOUN = words(UI_NOUN);

// How people describe an interface that does not work for its users.
const COMPLAINT = words(
  'mess|cluttered|ugly|confus(?:e|es|ed|ing)|clunky|outdated|terrible|janky|cramped|' +
    'hard to (?:use|find|spot|read|complete)|(?:get|gets|getting) (?:lost|stuck)|gives? up|drop(?:s|ping)?[ -]off'
);

// ---- Audit: asks for a judgment, and about the experience rather than the code ----

const REVIEW = words(
  "review|audit|critique|evaluat(?:e|ion)|assess(?:ment)?|feedback|what(?:'s|s| is) wrong|look (?:over|at)|" +
    'walk through|go through|hold up|report (?:every|all|any)|list (?:the|every|everything|all)|' +
    "no (?:code )?(?:changes|fixes|edits)|(?:don'?t|do not) (?:change|fix)|(?:just|only) (?:want )?the (?:feedback|list)"
);
const UX_QUALITY = words(
  'UX|UI|usability|accessibility|a11y|user experience|heuristics?|hierarchy|spacing|contrast|colou?r[ -]?blind'
);
const LOOKS = words('design|look(?:s|ing)?|layout');

// ---- Greenfield: a whole application that does not exist yet ----

// Words between "a" and "app". No prepositions, so "a screen in the driver app" is not a new app.
const MODIFIERS = "(?:(?!(?:in|on|for|to|of|from|with|and|the)\\b)[\\w'-]+ ){0,4}?";
const APP = '(?:web ?app|app|ap+lication|website|web ?site|game|product(?! (?:page|screen|card)))';
const NEW_APP = words(
  `(?:(?:build|make|create|design|desgin|start|need|want|'d like|would like)(?: me)?|idea for) (?:a|an) ${MODIFIERS}${APP}`
);
// "From scratch" also describes documents and rewrites, so it needs an app itself.
// Only a new project may name just the platform.
const FROM_NOTHING = words('from scratch|from zero|brand new|nothing exists|no code yet');
const NAMES_APP = words(APP);
const NEW_PROJECT = words('new project');
const NAMES_PLATFORM = words(`${APP}|ios|ipad|iphone|android|swiftui`);

// ---- Redesign: existing interface, made better ----

const REWORK_VERB =
  '(?:redesign|revamp|rework|rethink|restructure|restyle|reorgani[sz]e|moderni[sz]e|declutter|simplify|' +
  'streamline|clean up|tidy up|polish|facelift)';
// Verb and noun within one sentence, in either order.
const REWORK = [
  words(`${REWORK_VERB}\\b[^.?!\\n]{0,60}?\\b${UI_NOUN}`),
  words(`${UI_NOUN}\\b[^.?!\\n]{0,40}?\\b${REWORK_VERB}`),
];
// "... looks old. Modernize it": the interface is named in one sentence, the verb points back at it.
const IMPROVE = [
  words(`${REWORK_VERB} (?:it|this|that)`),
  words(`make (?:[\\w'-]+ ){0,4}?(?:nicer|prettier|cleaner|better|easier to use)`),
  words(`${UI_NOUN} (?:[\\w-]+ ){0,2}?look (?:better|nicer|cleaner|modern)`),
];

// ---- Feature: something new inside an existing interface ----

// "need", "want" and "like" only count before an article: "looks like the page" asks for nothing.
const ADD = words(
  `(?:add|build|implement|create|put|introduce|(?:need|want|'d like|would like) (?:a|an)) ` +
    `(?:[\\w'-]+ ){0,5}?${UI_NOUN}`
);
// Indirect requests: "users should be able to ...", "can we let customers ...".
const PEOPLE = '(?:users|customers|members|visitors|admins|staff|teachers|students|parents|patients|drivers|people)';
// Such a sentence can be about permissions or limits, so it also has to name an interface.
const NAMES_SURFACE = words('app|website|web ?site|portal');
const ABILITY = words(
  `${PEOPLE} (?:should|need to|needs to|want to|wants to|must) (?:also )?be able to|(?:let|allow) (?:our |the )?${PEOPLE}`
);

// ---- Signs that the request is about code, data or operations ----

const TECHNICAL = [
  words(
    'api|endpoints?|database|db|schema|sql|quer(?:y|ies)|migration|tests?|CI|pipeline|deploy\\w*|server|' +
      'backend|microservice|docker\\w*|kubernetes|terraform|nginx|redis|grafana|metrics|logs|logging|log files?|' +
      'cron|queue|cach\\w+|memory|performance|slow|latency|bug|exception|stack trace|crash\\w*|' +
      'fail(?:s|ed|ing|ure)?|throws?|timeout|times out|dependenc(?:y|ies)|librar(?:y|ies)|npm|imports?|bundle|' +
      'git|merge|rebase|commits?|refactor\\w*|script|param(?:eter)?s?|the build|https?|webhooks?|handlers?|' +
      'responses?|pars(?:e|es|er|ers|ing)|e2e|playwright|cypress|selenium|page objects?|backups?|axios|' +
      'functions?|components?|modules?|hooks'
  ),
  // Documents have pages and sections too.
  words('readme|docs|documentation|changelog'),
  // An "error state" or "error message" is interface work; other errors are not.
  words('errors?(?! (?:state|message|page|screen)s?\\b)|\\w+Error'),
  words('(?:authorization|security-policy|request|response) headers?|(?:returns?|status) (?:a )?[45]\\d\\d'),
  /\.(?:tsx?|jsx|py|cs|go|rs|java|rb|json|ya?ml|sh)\b/i,
];

const any = (patterns, text) => patterns.some((pattern) => pattern.test(text));

// The first match wins, from the most specific kind of request to the least.
function workflow(text) {
  const namesUi = HAS_UI_NOUN.test(text);

  const aboutExperience = UX_QUALITY.test(text) || COMPLAINT.test(text) || (namesUi && LOOKS.test(text));
  if (REVIEW.test(text) && aboutExperience) return 'audit';

  const fromNothing = FROM_NOTHING.test(text) && NAMES_APP.test(text);
  const newProject = NEW_PROJECT.test(text) && NAMES_PLATFORM.test(text);
  if (NEW_APP.test(text) || fromNothing || newProject) return 'greenfield';

  if (any(REWORK, text) || (namesUi && (COMPLAINT.test(text) || any(IMPROVE, text)))) return 'redesign';
  if (ADD.test(text) || (ABILITY.test(text) && (namesUi || NAMES_SURFACE.test(text)))) return 'feature';
  return 'none';
}

function routePrompt(text) {
  if (typeof text !== 'string' || SILENT.test(text)) return { route: 'none', confidence: 'low' };
  const request = text.slice(0, MAX_LENGTH).replace(/’/g, "'");
  const route = workflow(request);
  const confidence = route !== 'none' && !any(TECHNICAL, request) ? 'high' : 'low';
  return { route, confidence };
}

module.exports = { routePrompt };
