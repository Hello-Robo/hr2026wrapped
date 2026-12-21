import { handleWishRequest } from '../lib/wishes.js';

function bucketStore(bucket) {
  return {
    async list(prefix, cursor) {
      const page = await bucket.list({prefix, cursor});
      return {keys: page.objects.map(item => item.key), cursor: page.truncated ? page.cursor : undefined};
    },
    async read(key) {
      const item = await bucket.get(key);
      return item ? item.json() : null;
    },
    write(key, value) {
      return bucket.put(key, JSON.stringify(value));
    }
  };
}

export default {
  async fetch(request,env) {
    const path = new URL(request.url).pathname;
    const match = path.match(/^\/api\/([a-z]+)\/(unlock|wish|sent)$/);
    if (match) {
      try { return await handleWishRequest(request,{store:bucketStore(env.BUCKET),verifiers,profiles,localPreview:env.localPreview === true}); }
      catch { return json({error:'Couldn’t connect. Please try again.'},503); }
    }
    const file = assets[path === '/' ? '/index.html' : path];
    if (!file || !['GET','HEAD'].includes(request.method)) return new Response('Not found',{status:404});
    const bytes = request.method === 'HEAD' ? null : Uint8Array.from(atob(file.data), ch=>ch.charCodeAt(0));
    return new Response(bytes,{headers:{'Content-Type':file.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
  }
};
