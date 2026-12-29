'use strict';

// Reads the file with the steps of an agent that Claude Code keeps (JSON lines). Everything that is recorded about a run comes from it: the
// words that the agent got, its last message, its model, its tokens, its time, and every call of a tool.

const parseLine = (line) => {
  try {
    return JSON.parse(line) ?? {};
  } catch {
    return {};
  }
};
const textsOf = (content) => (typeof content === 'string' ? [content] : (Array.isArray(content) ? content : []).flatMap((block) => (block?.type === 'text' ? [block.text] : typeof block === 'string' ? [block] : [])));
/** How an agent hands its last message over. Its text is the message. */
const HAND_BACK = 'SubagentHandback';

/** The last words of an agent, or null when it broke off: its last step is then a call of a tool, or an error. */
function readEnd(last) {
  if (!last || last.isError) return null;
  const handed = last.blocks.find(({ type, name }) => type === 'tool_use' && name === HAND_BACK);
  if (handed) return String(handed.input?.message ?? '').trim() || null;
  if (last.blocks.some(({ type }) => type === 'tool_use')) return null;
  return textsOf(last.blocks).join('\n').trim() || null;
}

/** The tokens of all steps. `new` is what counts most for a plan: what was sent for the first time, and what was written. */
function sumUsage(usages) {
  const sum = (field) => usages.reduce((total, usage) => total + (usage?.[field] ?? 0), 0);
  const [input, cacheWrite, cacheRead, output] = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'].map(sum);
  return { input, cacheWrite, cacheRead, output, new: input + cacheWrite + output };
}

/**
 * Gives {prompt, message, models, usage, minutes, calls: [{name, input, cwd, result}], skills}, or null for a text that is no such file.
 * `message` is null when the agent broke off. `skills` is the list of skills that the session offered.
 */
function readTranscript(text) {
  const lines = text.split('\n').filter((line) => line.trim()).map(parseLine);
  // One message has a line for each of its blocks, all with the same id and the same figures.
  const messages = new Map();
  for (const { type, message, isApiErrorMessage, cwd } of lines) {
    if (type !== 'assistant' || !Array.isArray(message?.content)) continue;
    const key = message.id ?? `line ${messages.size}`;
    const known = messages.get(key) ?? { blocks: [] };
    messages.set(key, { blocks: [...known.blocks, ...message.content.map((block) => ({ ...block, cwd }))], usage: message.usage, model: message.model, isError: Boolean(isApiErrorMessage) || message.model === '<synthetic>' });
  }
  if (!messages.size) return null;
  const answers = [...messages.values()];
  const users = lines.filter(({ type }) => type === 'user');
  const results = new Map(users.flatMap(({ message }) => (Array.isArray(message?.content) ? message.content : [])).filter(({ type }) => type === 'tool_result').map((block) => [block.tool_use_id, textsOf(block.content).join('\n')]));
  const prompt = users.find(({ isMeta }) => !isMeta);
  // Before the prompt stands what was said in the session, with the time when it was said. That can be hours earlier.
  const start = Date.parse(prompt?.timestamp);
  const times = lines.map(({ timestamp }) => Date.parse(timestamp)).filter((time) => time >= start);
  return {
    prompt: textsOf(prompt?.message?.content).join('\n'),
    message: readEnd(answers.at(-1)),
    models: [...new Set(answers.filter(({ isError }) => !isError).map(({ model }) => model).filter(Boolean))],
    usage: sumUsage(answers.map(({ usage }) => usage)),
    minutes: times.length ? Math.round((Math.max(...times) - start) / 6000) / 10 : 0,
    calls: answers.flatMap(({ blocks }) => blocks).filter(({ type }) => type === 'tool_use').map(({ id, name, input, cwd }) => ({ name, input: input ?? {}, cwd: cwd ?? '', result: results.get(id) ?? '' })),
    skills: lines.filter(({ attachment }) => attachment?.type === 'skill_listing').map(({ attachment }) => String(attachment.content ?? '')).join('\n'),
  };
}

module.exports = { HAND_BACK, readTranscript };
