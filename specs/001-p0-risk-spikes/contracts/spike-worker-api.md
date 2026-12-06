# Contract: Spike Worker API (spike 4, used by spike 2)

A minimal Worker with the R2 binding `BUCKET` (bucket `vaulty-spike`) and these secrets: `SPIKE_TOKEN`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID`. P0 only: auth is a static bearer token. Device-signature auth is P1 work.

Every request needs `Authorization: Bearer {SPIKE_TOKEN}`, or it gets `401`. Bodies are JSON.

## POST /mpu/create

Request: `{ "size": <ciphertext bytes>, "partSize": 8388608 }`
Response `200`: `{ "key": "<uuid>", "uploadId": "<id>", "partCount": <n> }`
The Worker generates `key` itself (a random UUID), never from client input.

## POST /mpu/sign

Request: `{ "key", "uploadId", "parts": [1, 2, ...] }` (at most 100 per call)
Response `200`: `{ "urls": { "1": "<presigned PUT>", ... }, "expiresAt": "<ISO-8601>" }`
- Each URL is a SigV4 presigned `PUT` for UploadPart (`partNumber`, `uploadId`), valid for 3600 s, signing only the host header, with no checksum headers.
- The client PUTs the raw part bytes and reads the `ETag` response header.

## POST /mpu/part (fallback transport: proxy through the Worker)

Query: `?key&uploadId&partNumber`. Body: raw part bytes (≤ 8 MiB).
Response `200`: `{ "partNumber", "etag" }`

## POST /mpu/complete

Request: `{ "key", "uploadId", "parts": [{ "partNumber", "etag" }, ...] }` (sorted, complete)
Response `200`: `{ "key", "size", "etag" }`. `409` if R2 rejects the part list.
Idempotent: if the object already exists with the same size, return `200`.

## POST /mpu/abort

Request: `{ "key", "uploadId" }`. Response `204`.

## Verifying byte identity

There is no Worker endpoint for this. Hashing a 300 MB object would exceed the free-tier Worker CPU limit. Verify locally instead:

```bash
pnpm -C spikes/worker dlx wrangler r2 object get vaulty-spike/<key> --remote --file /tmp/obj.vlt && sha256sum /tmp/obj.vlt
```

## Errors

`400` for a malformed body, `401` for bad auth, `404` for an unknown upload, `409` when complete is rejected, and `502` for an R2 error, which carries its error code in `{ "error": "..." }`.

## Contract tests (`spikes/worker/test`)

- create → sign → complete over a local Miniflare R2 produces an object of the stated size. Presigned PUTs are exercised against the real bucket in the quickstart, because Miniflare does not serve the S3 API.
- Missing or wrong token → 401 on every route.
- complete with a missing part → 409.
- abort, then complete → 404 or 409.
