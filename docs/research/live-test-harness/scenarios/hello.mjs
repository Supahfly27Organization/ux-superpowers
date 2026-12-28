// Smallest scenario: one tool call, then a final answer.
export default ({ tools, counts }) => {
  if (!tools.includes('Write')) return { key: 'aux', c: ['aux'] };
  return { key: 'main', c: (counts.main || 0) === 0 ? [{ n: 'Bash', i: { command: 'echo hello', description: 'Say hello' } }] : ['Done.'] };
};
