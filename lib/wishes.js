// Wish API logic shared by the Vercel function. Mirrors worker/index.js, but takes
// its storage as a small interface so it can run on Vercel Blob (or a local file store).
//   store.list(prefix, cursor) -> { keys: string[], cursor?: string }
//   store.read(key)            -> parsed JSON object, or null
//   store.write(key, value)    -> stores value as JSON
const encoder = new TextEncoder();
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

async function matchesPassword(password, verifier) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: encoder.encode(verifier.salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  const bytes = new Uint8Array(bits);
  let mismatch = 0;
  for (let i = 0; i < bytes.length; i++) mismatch |= bytes[i] ^ parseInt(verifier.hash.slice(2 * i, 2 * i + 2), 16);
  return mismatch === 0;
}

async function readWishes(store, prefix) {
  const messages = [];
  let cursor;
  do {
    const page = await store.list(prefix, cursor);
    const notes = await Promise.all(page.keys.map(key => store.read(key)));
    for (const note of notes) if (note) messages.push(note);
    cursor = page.cursor;
  } while (cursor);
  return messages.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(note => note.text);
}

export async function handleWishRequest(request, { store, verifiers }) {
  const match = new URL(request.url).pathname.match(/^\/api\/([a-z]+)\/(unlock|wish)$/);
  if (!match) return json({ error: 'Not found.' }, 404);
  const [, member, action] = match;
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Invalid origin.' }, 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'Expected JSON.' }, 415);
  const raw = await request.text();
  if (raw.length > 8000) return json({ error: 'Message too long.' }, 413);
  let data;
  try { data = JSON.parse(raw); } catch { return json({ error: 'Invalid message.' }, 400); }
  if (!Object.hasOwn(verifiers, member)) return json({ error: 'Unknown profile.' }, 404);
  const prefix = 'wishes/' + member + '/';
  if (action === 'unlock') {
    if (typeof data?.password !== 'string' || data.password.length > 256 || !await matchesPassword(data.password, verifiers[member])) {
      return json({ error: 'That password didn’t match. Try again.' }, 401);
    }
    return json({ wishes: await readWishes(store, prefix) });
  }
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  if (!text || text.length > 1000 || !/^[0-9a-f-]{36}$/.test(data?.id ?? '')) return json({ error: 'Enter a wish of up to 1,000 characters.' }, 400);
  // A retry with the same submission ID overwrites the same note, so it is stored once.
  await store.write(prefix + data.id, { text, createdAt: new Date().toISOString() });
  return json({ saved: true }, 201);
}
