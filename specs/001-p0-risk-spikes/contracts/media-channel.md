# Contract: Media Channel (spike 1)

How the WebView's `<video>` receives decrypted bytes. The same handler logic sits behind two transports; see [research R2](../research.md#r2-serving-decrypted-media-to-the-webview-with-range).

## Transports

| Transport | URL seen by `<video>` | Notes |
|---|---|---|
| A. Custom protocol | `vault://localhost/v/{asset_id}` on Linux, `http://vault.localhost/v/{asset_id}` on Android | Registered as an asynchronous URI scheme protocol |
| B. Loopback HTTP (fallback) | `http://127.0.0.1:{port}/{token}/v/{asset_id}` | Binds 127.0.0.1 only, on a random port; `token` is 32 random bytes in hex, generated per app session |

## Request handling

| Request | Response |
|---|---|
| No `Range` header | `200`, `Content-Length: plaintext_len`, `Accept-Ranges: bytes`, full body streamed |
| `Range: bytes=a-b` with a ≤ b < len | `206`, `Content-Range: bytes a-b/len`, `Content-Length: b-a+1` |
| `Range: bytes=a-` | `206`, from a to len-1. The server MAY cap the body at a window (e.g. 8 MiB) and say so accurately in `Content-Range` |
| `Range: bytes=-n` | `206`, the last n bytes |
| `a ≥ len` | `416`, `Content-Range: bytes */len` |
| Unknown `asset_id`, or a wrong or missing token (B) | `404`, with no detail |
| Decryption failure (tampered chunk) | The connection is aborted mid-body. Bytes from a failed chunk are never sent |

Always set: `Content-Type` (e.g. `video/mp4`) and `Cache-Control: no-store`.

## Invariants

- Bytes are decrypted chunk by chunk into memory and written to the response. Nothing goes to disk (spec FR-003).
- Several concurrent connections for the same asset are allowed, and each has its own reader.
- The DEK is held by the Rust handler. It is never passed to JS.

## Instrumentation for the finding

Every request is logged with method, `Range`, status, the `Content-Range` sent, bytes sent, chunks decrypted and time to first byte. This log is the main evidence that the platform really sent `Range` headers.
