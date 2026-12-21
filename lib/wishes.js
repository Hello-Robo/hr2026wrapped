// Shared by Vercel and the bundled worker.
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

// Dec 22 at midnight in New York. Session credentials stay in browser memory.
const release = Date.parse('2026-12-22T00:00:00-05:00');
const lifetime = 24 * 60 * 60 * 1000;
// Members who can open their Wrapped from the waiting page before it unlocks.
const earlyAccess = new Set(['vlad']);

async function sessionKey(verifier) {
  return crypto.subtle.importKey('raw', encoder.encode(verifier.hash),
    {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify']);
}

async function issueSession(member, verifier) {
  const expires = Date.now() + lifetime;
  const signature = await crypto.subtle.sign('HMAC', await sessionKey(verifier),
    encoder.encode('wrapped-2026:' + member + ':' + expires));
  return {member, expires, proof:btoa(String.fromCharCode(...new Uint8Array(signature)))};
}

async function authenticated(session, verifiers) {
  if (typeof session?.member !== 'string' || !Object.hasOwn(verifiers, session.member) ||
      !Number.isSafeInteger(session.expires) || session.expires <= Date.now() ||
      typeof session.proof !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(session.proof)) return false;
  const signature = Uint8Array.from(atob(session.proof), c => c.charCodeAt(0));
  return crypto.subtle.verify('HMAC', await sessionKey(verifiers[session.member]), signature,
    encoder.encode('wrapped-2026:' + session.member + ':' + session.expires));
}

async function progress(store, member, verifiers) {
  const prefix = 'given/2026/' + member + '/';
  const given = [];
  let cursor;
  do {
    const page = await store.list(prefix, cursor);
    for (const key of page.keys) {
      const id = key.slice(prefix.length);
      if (id !== member && Object.hasOwn(verifiers, id)) given.push(id);
    }
    cursor = page.cursor;
  } while (cursor);
  return [...new Set(given)];
}

// The sender's own marker names the note they last sent, so only they can reopen it.
// Markers from before editing existed have no id; those wishes stay as they are.
const markerKey = (from, to) => 'given/2026/' + from + '/' + to;
async function sentId(store, from, to) {
  return (await store.read(markerKey(from, to)))?.id ?? null;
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
  return messages.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(note =>
    note.signature ? { text: note.text, signature: note.signature } : note.text
  );
}

export async function handleWishRequest(request, { store, verifiers, profiles, localPreview = false }) {
  const match = new URL(request.url).pathname.match(/^\/api\/([a-z]+)\/(unlock|wish|sent)$/);
  if (!match) return json({ error: 'Not found.' }, 404);
  const [, member, action] = match;
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Invalid origin.' }, 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'Expected JSON.' }, 415);
  const raw = await request.text();
  if (raw.length > 72000) return json({ error: 'Message too long.' }, 413);
  let data;
  try { data = JSON.parse(raw); } catch { return json({ error: 'Invalid message.' }, 400); }
  if (!Object.hasOwn(verifiers, member)) return json({ error: 'Unknown profile.' }, 404);
  const prefix = 'wishes/' + member + '/';
  let session = data?.session;
  if (action === 'unlock' && typeof data?.password === 'string') {
    if (data.password.length > 256 || !await matchesPassword(data.password, verifiers[member])) {
      return json({ error: 'That password didn’t match. Try again.' }, 401);
    }
    session = await issueSession(member, verifiers[member]);
  } else if (!await authenticated(session, verifiers)) {
    return json({error:'Please sign in again.'}, 401);
  }
  if (action === 'unlock') {
    if (session.member !== member) return json({error:'Please sign in again.'}, 403);
    const given = await progress(store, member, verifiers);
    // Shak needs no wishes: his Wrapped simply opens on release day.
    const required = member === 'shak' ? 0 : 4;
    const must = member === 'shak' ? null : 'shak';
    const now = Date.now();
    const ready = now >= release && given.length >= required && (!must || given.includes(must));
    // The loopback dev server opts everyone in; early-access members may preview anywhere.
    // Previewing never changes progress or marks the Wrapped as opened.
    const preview = (localPreview === true || earlyAccess.has(member)) && !ready;
    const available = ready || (preview && data.preview === true);
    const key = 'opened/2026/' + member;
    if (data.open === true) {
      if (!available) return json({error:'Your Wrapped is still locked.'}, 403);
      if (!preview) await store.write(key, {opened:true});
      return json({opened:true});
    }
    const [wishes, marker] = available
      ? await Promise.all([readWishes(store, prefix), preview ? null : store.read(key)]) : [null, null];
    const ids = await Promise.all(given.map(to => sentId(store, member, to)));
    const editable = given.filter((_, i) => ids[i]);
    return json({ session, given, editable, required, must, release, now, wishes, opened:!!marker?.opened,
      profile:wishes ? profiles[member] ?? {} : null, preview });
  }
  if (member === session.member) return json({error:'Choose another teammate.'}, 400);
  let id = data?.id, createdAt = new Date().toISOString();
  if (action === 'sent' || data?.edit === true) {
    // The note comes from the signed-in sender's marker, never from an ID in the request.
    id = await sentId(store, session.member, member);
    const note = id && await store.read(prefix + id);
    if (!note) return json({error:'This wish can’t be edited.'}, 404);
    if (action === 'sent') return json({text:note.text, signature:note.signature});
    createdAt = note.createdAt;
  }
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  if (!text || text.length > 1000 || !/^[0-9a-f-]{36}$/.test(id ?? '')) return json({ error: 'Enter a wish of up to 1,000 characters.' }, 400);
  // Accept only the drawing pad’s numeric path commands, never SVG markup.
  const signature = data.signature;
  if (!Array.isArray(signature) || !signature.length ||
      signature.length > 256 || signature.some(d => typeof d !== 'string' || !/^M[0-9., Ql]+$/.test(d)) || !signature.some(d => d.includes('Q'))) {
    return json({error:'Please redraw your signature.'}, 400);
  }
  // A retry with the same submission ID overwrites the same note, so it is stored once.
  await store.write(prefix + id, { text, signature, createdAt });
  // A single marker per recipient counts distinct teammates across devices.
  await store.write(markerKey(session.member, member), {sent:true, id});
  return json({ saved: true }, 201);
}
