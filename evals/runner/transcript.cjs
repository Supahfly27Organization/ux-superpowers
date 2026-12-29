'use strict';

// What an agent really did, from the file with its steps that Claude Code keeps (JSON lines). Better than its own word: it shows the model,
// and every path that a tool was given. A text that a program reads without naming it in the call stays unseen.

/** Gives {models, calls: [{name, input}]}, or null for a text that is no such file. */
function readTranscript(text) {
  const steps = text.split('\n').filter((line) => line.trim()).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const messages = steps.filter(({ type, message }) => type === 'assistant' && Array.isArray(message?.content)).map(({ message }) => message);
  if (!messages.length) return null;
  const calls = messages.flatMap(({ content }) => content).filter(({ type }) => type === 'tool_use').map(({ name, input }) => ({ name, input: JSON.stringify(input).replace(/\\+/g, '/') }));
  return { models: [...new Set(messages.map(({ model }) => model).filter((model) => model && model !== '<synthetic>'))], calls };
}

/** Why a run does not count by its steps, or null. `skill` is the path of the skill inside the plugin, `kit` the name of its folder. */
function explainSteps({ models, calls }, { side, set, skill, kit, model }) {
  const other = models.find((one) => !one.startsWith(model));
  if (other) return `A part of the run used ${other}, and all runs use ${model}`;
  const has = (text) => calls.some(({ input }) => input.includes(text));
  if (set === 'find-skill') return null;
  if (calls.some(({ input }) => /evals\/(?:scenarios|fixtures|runner|results)/.test(input))) return 'The agent looked into the evaluation itself';
  if (calls.some(({ name }) => name === 'Agent' || name === 'Task')) return 'The agent started other agents';
  if (side === 'without') return has(kit) || calls.some(({ name, input }) => name === 'Skill' && input.includes('ux-superpowers:')) ? 'The side without the plugin used the plugin' : null;
  // Two calls may share the path, such as a "cd" and a "cat".
  return has(kit) && has(skill) ? null : 'The side with the plugin did not read the skill';
}

module.exports = { explainSteps, readTranscript };
