// Vercel Blob adapter for lib/wishes.js. Wishes are private blobs: only this
// function (via BLOB_READ_WRITE_TOKEN) can list or read them.
import { list, get, put } from '@vercel/blob';

export const blobStore = {
  async list(prefix, cursor) {
    const page = await list({ prefix, cursor });
    return { keys: page.blobs.map(b => b.pathname), cursor: page.hasMore ? page.cursor : undefined };
  },
  async read(key) {
    const result = await get(key, { access: 'private' });
    if (!result?.stream) return null;
    return await new Response(result.stream).json();
  },
  async write(key, value) {
    await put(key, JSON.stringify(value), {
      access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
    });
  },
};
