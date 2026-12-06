export interface Env {
  BUCKET: R2Bucket;
  SPIKE_TOKEN: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_ACCOUNT_ID: string;
}

const encoder = new TextEncoder();

// Hashing to a fixed 32 bytes keeps the comparison independent of the input
// length, so a wrong token cannot be found one byte at a time.
async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const [hashedA, hashedB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const aBytes = new Uint8Array(hashedA);
  const bBytes = new Uint8Array(hashedB);
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i]! ^ bBytes[i]!;
  }
  return diff === 0;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const presented = request.headers.get("Authorization") ?? "";
    if (!(await constantTimeEqual(presented, `Bearer ${env.SPIKE_TOKEN}`))) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
    return Response.json({ error: "not found" }, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
