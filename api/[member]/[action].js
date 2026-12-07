// POST /api/<member>/unlock and /api/<member>/wish
import { handleWishRequest } from '../../lib/wishes.js';
import { blobStore } from '../../lib/blob-store.js';

// Password verifiers come from the VERIFIERS env var (the contents of worker/verifiers.json),
// so the hashes never live in the public repo.
let verifiers;
const handle = request => {
  try { verifiers ??= JSON.parse(process.env.VERIFIERS); }
  catch { return Response.json({ error: 'Server is not configured.' }, { status: 500 }); }
  return handleWishRequest(request, { store: blobStore, verifiers })
    .catch(() => Response.json({ error: 'Couldn’t connect. Please try again.' }, { status: 503 }));
};

export const GET = handle;
export const POST = handle;
