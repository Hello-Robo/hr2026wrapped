// Local dev server: builds the worker, then serves it with a file-backed stand-in for the R2 bucket.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
const worker = (await import(pathToFileURL('dist/server/index.js').href + '?t=' + Date.now())).default;

const root = '.dev-bucket';
const BUCKET = {
  async list({ prefix }) {
    const dir = join(root, prefix);
    let names = [];
    try { names = await readdir(dir); } catch {}
    return { objects: names.map(n => ({ key: prefix + n })), truncated: false };
  },
  async get(key) {
    try { const text = await readFile(join(root, key), 'utf8'); return { json: async () => JSON.parse(text) }; }
    catch { return null; }
  },
  async put(key, value) {
    await mkdir(dirname(join(root, key)), { recursive: true });
    await writeFile(join(root, key), value);
  },
};

const port = Number(process.env.PORT) || 8787;
createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
  const host = req.headers.host === '127.0.0.1:' + port ? '127.0.0.1' : 'localhost';
  const request = new Request(`http://${host}:${port}${req.url}`, { method: req.method, headers: req.headers, body });
  const localPreview = req.headers.host === 'localhost:' + port || req.headers.host === '127.0.0.1:' + port;
  const response = await worker.fetch(request, { BUCKET, localPreview });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`Dev server on http://localhost:${port}`));
