// POST /api/<member>/unlock, /api/<member>/wish and /api/<member>/sent
import { handleWishRequest } from '../../lib/wishes.js';
import { blobStore } from '../../lib/blob-store.js';

// Password verifiers come from the VERIFIERS env var (the contents of worker/verifiers.json),
// so the hashes never live in the public repo.
let verifiers, profiles;
const handle = request => {
  try {
    verifiers ??= JSON.parse(process.env.VERIFIERS);
    // A preview without personal stories can still use the sample story renderer.
    profiles ??= process.env.VERCEL_ENV === 'preview' && !process.env.WRAPPED_PROFILES
      ? {} : JSON.parse(process.env.WRAPPED_PROFILES);
  }
  catch { return Response.json({ error: 'Server is not configured.' }, { status: 500 }); }
  return handleWishRequest(request, { store: blobStore, verifiers, profiles })
    .catch(() => Response.json({ error: 'Couldn’t connect. Please try again.' }, { status: 503 }));
};

export const GET = handle;
export const POST = handle;
