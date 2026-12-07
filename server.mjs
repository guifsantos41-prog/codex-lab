import http from 'node:http';
import { readFile } from 'node:fs/promises';

const contentTypes = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
};
const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'",
  "img-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);

http.createServer(async (request, response) => {
  response.setHeader('Content-Security-Policy', policy);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const path = request.url.split('?')[0];
  const file = path === '/' ? '/index.html' : path;
  if (!/^\/(?:index\.html|src\/(?:favicon\.svg|[a-z-]+\.(?:css|js)))$/.test(file)) {
    response.writeHead(404).end();
    return;
  }

  try {
    const data = await readFile(new URL('.' + file, import.meta.url));
    const extension = file.split('.').at(-1);
    response.writeHead(200, { 'Content-Type': contentTypes[extension] });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, host, () => console.log(`ProjectHub em http://${host}:${port}`));
