import fs from 'node:fs';
import type { Connect, Plugin } from 'vite';

/** Answers /api from dev/answers.json, so that the app runs without its server. "GET /api/x" is a key, "POST /api/x" another. */
export function standIn(): Plugin {
  const answer: Connect.NextHandleFunction = (request, response, next) => {
    if (!request.url?.startsWith('/api/')) return next();
    const answers = JSON.parse(fs.readFileSync(new URL('./answers.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const found = answers[`${request.method} ${request.url.split('?')[0]}`];
    response.statusCode = found === undefined ? 404 : 200;
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(found ?? { message: 'This does not exist.' }));
  };
  return {
    name: 'stand-in',
    configureServer: ({ middlewares }) => { middlewares.use(answer); },
    configurePreviewServer: ({ middlewares }) => { middlewares.use(answer); },
  };
}
