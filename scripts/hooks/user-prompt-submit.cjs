'use strict';

const { routePrompt } = require('../lib/routing.cjs');

// Loads nothing else: this runs for every prompt, also where there is no project.
function handle({ prompt }, { config }) {
  if (config?.enforcement === 'off') return null;
  const { route, confidence } = routePrompt(prompt);
  if (confidence !== 'high') return null;
  return {
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: `This prompt looks like UX work (workflow: ${route}), `
        + 'and the skill ux-superpowers:using-ux-superpowers describes how to start that, '
        + 'and when Product Superpowers and superpowers:brainstorming come, if they are installed.',
    },
  };
}

module.exports = { handle };
