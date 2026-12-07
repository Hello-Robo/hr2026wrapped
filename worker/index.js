const encoder = new TextEncoder();
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control':'no-store' } });

async function matchesPassword(password, verifier) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(verifier.salt),iterations:100000,hash:'SHA-256'},key,256);
  const bytes = new Uint8Array(bits);
  let mismatch = 0;
  for (let i=0; i<bytes.length; i++) mismatch |= bytes[i] ^ parseInt(verifier.hash.slice(2*i,2*i+2),16);
  return mismatch === 0;
}

async function readWishes(bucket, prefix) {
  const messages = [];
  let cursor;
  do {
    const page = await bucket.list({prefix, cursor});
    const notes = await Promise.all(page.objects.map(async item => {
      const obj = await bucket.get(item.key);
      return obj ? await obj.json() : null;
    }));
    for (const note of notes) if (note) messages.push(note);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return messages.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(note=>note.text);
}

async function memberAction(request, env, member, action) {
  if (request.method !== 'POST') return json({error:'Use POST.'},405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({error:'Invalid origin.'},403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({error:'Expected JSON.'},415);
  const raw = await request.text();
  if (raw.length > 8000) return json({error:'Message too long.'},413);
  let data;
  try { data = JSON.parse(raw); } catch { return json({error:'Invalid message.'},400); }
  if (!Object.hasOwn(verifiers,member)) return json({error:'Unknown profile.'},404);
  const prefix = 'wishes/' + member + '/';
  if (action === 'unlock') {
    if (typeof data?.password !== 'string' || data.password.length > 256 || !await matchesPassword(data.password,verifiers[member])) {
      return json({error:'That password didn’t match. Try again.'},401);
    }
    return json({wishes:await readWishes(env.BUCKET,prefix)});
  }
  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  if (!text || text.length > 1000 || !/^[0-9a-f-]{36}$/.test(data?.id ?? '')) return json({error:'Enter a wish of up to 1,000 characters.'},400);
  // A retry with the same submission ID writes the same note once.
  await env.BUCKET.put(prefix + data.id,JSON.stringify({text,createdAt:new Date().toISOString()}));
  return json({saved:true},201);
}

export default {
  async fetch(request,env) {
    const path = new URL(request.url).pathname;
    const match = path.match(/^\/api\/([a-z]+)\/(unlock|wish)$/);
    if (match) {
      try { return await memberAction(request,env,match[1],match[2]); }
      catch { return json({error:'Couldn’t connect. Please try again.'},503); }
    }
    const file = assets[path === '/' ? '/index.html' : path];
    if (!file || !['GET','HEAD'].includes(request.method)) return new Response('Not found',{status:404});
    const bytes = request.method === 'HEAD' ? null : Uint8Array.from(atob(file.data), ch=>ch.charCodeAt(0));
    return new Response(bytes,{headers:{'Content-Type':file.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
  }
};
