# Research: P0 Risk Spikes

Phase 0 output for [plan.md](plan.md). Each entry gives the decision, the reason for it, and the alternatives considered. Findings marked **⚠ design change** contradict `docs/design.md` or an ADR. Under spec FR-019 they need the Owner's decision before P1.

## R1. Seekable chunk encryption format — ⚠ design change

**Status**: approved by the Owner on 2026-12-06 and applied to `docs/design.md`, the ADRs and the constitution (v1.1.0).

- **Decision**: Replace libsodium `secretstream` with a STREAM-style construction, as `age` and Tink streaming AEAD do. Each 4 MiB plaintext chunk is sealed independently with ChaCha20-Poly1305 under the file's DEK. The 12-byte nonce is `11-byte big-endian chunk counter || 1-byte last-chunk flag`. The file header carries a format version and the plaintext chunk size, and is bound as associated data.
- **Rationale**: `secretstream` chains state from one message to the next, so chunk *k* cannot be decrypted without first processing chunks 0..k-1. Seeking to the end of a 500 MB video would mean decrypting the whole file, which breaks spec SC-002 and the design's own "stream and seek" goal. STREAM decrypts any chunk on its own. The counter in the nonce makes reordered chunks fail. The last-chunk flag makes truncation fail, which constitution Principle VII requires. Every file has a fresh random DEK, so counter nonces never repeat under a key.
- **Alternatives**:
  - Keep `secretstream` and store a checkpoint every N chunks. Rejected: it leaks state into storage and adds complexity for no gain.
  - XChaCha20 with random per-chunk nonces stored inline. Rejected: it needs 24 extra bytes per chunk, and on its own it does not detect truncation or reordering.
- **Affects**: `docs/design.md` §3 and §7, ADR-0001, and the "Security & Platform Constraints" section of the constitution, which all name secretstream.

## R2. Serving decrypted media to the WebView with Range

- **Decision**: The spike tests **two channels** and records which one passes on each platform:
  1. **Custom protocol.** Tauri `register_asynchronous_uri_scheme_protocol` answers `206 Partial Content` with `Content-Range`. On Android the URL is `http://vault.localhost/...`.
  2. **Loopback HTTP server, the planned fallback.** It binds `127.0.0.1` on a random port, and every URL carries a per-session random 256-bit token. It serves the same decrypting range reader.
- **Rationale**: Public evidence for the custom protocol is weak.
  - wry's streaming example says only macOS and Windows support Range, and that Linux (WebKitGTK) hands the handler **empty request headers**.
  - A Tauri discussion reports Range failing on Android.
  - WebKit bug 146351 reports `<video>` through a custom scheme never reaching the handler on GTK.

  A loopback server is real HTTP, which every WebView media stack supports. Its risk is that other apps on the same device can reach the port, which the unguessable token and the loopback-only bind mitigate.
- **Alternatives**:
  - MSE (Media Source Extensions) fed from JS. Rejected: decrypted bytes would cross into JavaScript (constitution Principle I), and MSE needs fragmented MP4.
  - Decrypting to a temp file. Rejected by constitution Principle II.
- **Affects**: if the custom protocol fails anywhere, `docs/design.md` §2 and §11 change from "vault://" to "loopback server with token" on that platform.

## R3. Biometric-bound key on Android

- **Decision**:
  - **First try**: the official `tauri-plugin-biometric`, whose 2.x changelog adds `biometricCipher` (encrypt and decrypt with a key protected by strong biometrics). The spike verifies that the cipher really uses a Keystore key created with `setUserAuthenticationRequired(true)` and `BIOMETRIC_STRONG`, rather than being a UI-only gate.
  - **Fallback**: a small Kotlin Tauri plugin that wraps a Keystore AES-GCM key through `BiometricPrompt` with a `CryptoObject`.
  - **PIN path**: separate from the Keystore. PIN → Argon2id → KEK, which wraps the same test Master Key. The attempt counter is stored on the device.
- **Rationale**: a "real lock" needs the key release to be cryptographically gated (constitution Principle II). A plugin that only returns "authenticated: true" would not meet that bar. A Keystore key with `setInvalidatedByBiometricEnrollment(true)`, the default, is invalidated when fingerprints change, so the PIN path has to survive that (spec US3 scenario 4).
- **Alternatives**: `tauri-plugin-biometry`, a third-party crate that also claims Keystore-backed storage. It is kept as a second fallback because its mechanism isn't documented.

## R4. Desktop credential store (Linux)

- **Decision**: the `keyring` crate v3 with the pure-Rust Secret Service backend (zbus based, no libdbus or libsecret dev packages). The test target is gnome-keyring 51 on Fedora 45. The error path must not fall back to plaintext (spec FR-017).
- **Rationale**: it is widely used, needs no C dependencies, and is the same crate that will cover Windows DPAPI and the Windows Credential Manager in P1.
- **Alternatives**: calling the `secret-tool` CLI. Rejected because it is brittle and the secret would pass through argv or a pipe.

## R5. Resumable direct upload to R2

- **Decision**:
  - The Worker uses the R2 binding for `createMultipartUpload`, `resumeMultipartUpload(key, uploadId).complete(parts)` and `.abort()`.
  - It presigns **UploadPart** URLs (S3 API, signed in the Worker with `aws4fetch`, valid for 1 hour) so the device PUTs parts directly to R2.
  - The client persists `{uploadId, partSize, completed parts with ETag}` locally and resumes from that record. It does not depend on a server-side ListParts call.
  - Part size is 8 MiB. R2 needs every part except the last to be the same size, with a minimum of 5 MiB.
  - **Fallback**: proxy each part through the Worker (`multipartUpload.uploadPart`). An 8 MiB part is far below the 100 MB Worker body limit, and 10 GB comes to about 1,300 requests, well inside the 100k/day free quota.
- **Rationale**: R2's official presigned-URL page lists only GET, HEAD, PUT and DELETE. Community projects use presigned UploadPart successfully. The known pitfall is AWS SDK flexible-checksum headers causing `SignatureDoesNotMatch`, which `aws4fetch` without checksum headers avoids. The spike settles it against the real bucket.
- **Abandoned uploads**: explicit `abort` from the client, plus R2's default lifecycle, which aborts incomplete multipart uploads after 7 days.
- **Credentials**: the Worker holds an R2 S3 API token as a secret. Devices only ever receive presigned URLs (constitution Principle III, ADR-0002). In P0 the Worker uses a static bearer secret for auth. Device signatures are P1 work.

## R6. Background upload on Android 14+

- **Decision**:
  - **Primary**: a **User-Initiated Data Transfer (UIDT) job**, API 34+, using `JobInfo.Builder.setUserInitiated(true)`, the `RUN_USER_INITIATED_JOBS` permission, a `NET_CAPABILITY_NOT_METERED` network request, and `setEstimatedNetworkBytes`.
  - **Fallback**: a WorkManager long-running worker with `setForeground` (foreground service type `dataSync`) and the `UNMETERED` constraint.
- **Rationale**: UIDT is Android's purpose-built API for long transfers the user starts. It needs a notification, is exempt from App Standby quotas, and is the documented alternative to `dataSync` foreground services, which get new timeouts on Android 15. The system stops the job when the unmetered constraint stops holding, which delivers "pause on mobile data" (spec FR-006). It has to be scheduled while the app is visible, which fits "the Owner starts an upload".
- **Rust from a JobService**: the transfer engine is exposed through a JNI entry point that does not need the Tauri runtime to be initialized, because JobScheduler may restart the process without an Activity. The spike tests both cases: process still alive, and process killed and restarted by the system.

## R7. Keys during a locked background upload — ⚠ design refinement

**Status**: approved by the Owner on 2026-12-06 and applied to `docs/design.md`, the ADRs and the constitution (v1.1.0).

- **Decision**: a **Transfer Key**: a Keystore key (non-exportable, no user-auth requirement) that wraps the DEKs of queued uploads in a small queue store kept apart from the SQLCipher cache. Downloads need no key at all, because pinned and offline files are stored as the same ciphertext held in R2.
- **Rationale**: while locked, the Master Key and the SQLCipher cache are unavailable (constitution Principle II), yet a restarted JobService has to keep encrypting. The source file of an upload is already plaintext on the device, so guarding its DEK more strongly than the file itself adds nothing. Once an upload completes, its DEK leaves the queue store; from then on it exists only inside the item's encrypted metadata.
- **Affects**: `docs/design.md` §10 says a transfer "holds only that file's DEK" but not where that DEK lives across a process restart. This finding fills the gap. ADR-0005 needs a one-line consequence.

## R8. Toolchain on the Owner's machine

Facts gathered from the Fedora 45 workstation:

| Tool | State | Needed for |
|---|---|---|
| rustc/cargo 1.100 (Fedora package) | present | everything |
| rustup | **missing** | Android targets (`aarch64-linux-android` and others); the Fedora Rust package cannot add them |
| Node 22, pnpm 12 | present | Tauri frontend, Worker |
| Java | OpenJDK **25** (JDK 21 not packaged on F45) | Android Gradle builds; try JDK 25 first, fall back to a Temurin 21 tarball if Gradle rejects it |
| Android SDK, NDK, adb | **missing** | spikes 1–3 on Android |
| `tauri` CLI | **missing** | install with `cargo install tauri-cli --version '^2'` or as a pnpm dev dependency |
| `wrangler` | **missing** | run with `pnpm dlx wrangler` (no global install) |
| webkit2gtk4.1-devel | **missing** | building the Tauri app on Linux |
| gnome-keyring 51 | present | spike 5 |

Installing these is the Owner's call. [quickstart.md](quickstart.md) lists the commands.

## Sources

- [wry streaming example (Linux returns empty headers)](https://docs.rs/crate/wry/0.48.0/source/examples/streaming.rs)
- [Tauri discussion #12243: Range on Android](https://github.com/orgs/tauri-apps/discussions/12243)
- [WebKit bug 146351: `<video>` via custom URI scheme on GTK](https://bugs.webkit.org/show_bug.cgi?id=146351)
- [Tauri biometric plugin changelog (biometricCipher)](https://v2.tauri.app/release/biometric/)
- [tauri-plugin-biometry](https://docs.rs/crate/tauri-plugin-biometry/latest/source/README.md)
- [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [R2 upload objects (multipart via Workers)](https://developers.cloudflare.com/r2/objects/upload-objects)
- [R2 presigned UploadPart checksum pitfall](https://github.com/MketyDigital/mklms/pull/100)
- [Android user-initiated data transfer](https://developer.android.com/develop/background-work/background-tasks/uidt)
- [Google Maps on UIDT](https://android-developers.googleblog.com/2024/09/google-maps-improved-download-reliability-user-initiated-data-transfer-api.html)
