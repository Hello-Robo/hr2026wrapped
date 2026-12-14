import { readFile, writeFile, mkdir, readdir, copyFile } from 'node:fs/promises';
const types = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp',woff2:'font/woff2',ttf:'font/ttf',txt:'text/plain; charset=utf-8'};
const assets = {};
for (const name of await readdir('public')) {
  const type = types[name.split('.').pop()];
  if (!type) throw new Error('Unknown asset format: ' + name);
  assets['/' + name] = {type, data:(await readFile('public/' + name)).toString('base64')};
}
const verifiers = await readFile('worker/verifiers.json','utf8');
// Keep unreleased stories outside the public repository and static assets.
const { profiles } = await import('../lib/profiles.js').catch(error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  return {profiles:{}};
});
const wishes = await readFile('lib/wishes.js','utf8');
const worker = (await readFile('worker/index.js','utf8')).replace(
  "import { handleWishRequest } from '../lib/wishes.js';", () => wishes);
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
await writeFile('dist/server/index.js', 'const assets = '+JSON.stringify(assets)+';\nconst verifiers = '+verifiers+';\nconst profiles = '+JSON.stringify(profiles)+';\n'+worker);
