# Vaulty — Design

Status: settled (brainstorm), not built. Decisions with lasting trade-offs are recorded in `docs/adr/`. Domain terms are defined in `GLOSSARY.md`.

## 1. Scope

A personal, end-to-end encrypted vault for documents, images and videos, stored in the cloud and synced across devices.

- One owner, many devices. Desktop: Linux (Fedora) and Windows. Mobile: Android.
- Cloud storage is the only copy of the data. Devices hold caches.
- UI language: English only. Strings live in code; no i18n framework.
- A possible public release is self-hosted: each owner deploys their own Worker + R2. A public build has no downloader and no multi-tenant accounts. License if published: AGPL-3.0 (to be confirmed at release time).

Non-goals for now: iOS/macOS, multi-user accounts, realtime sync, collaborative editing, automatic camera-roll backup, Play Store distribution.

## 2. Architecture

```
 ┌────────────── Device (Tauri v2) ──────────────┐
 │ Svelte 5 UI  ──invoke──►  Rust core            │
 │   ▲                        ├ crypto, keys      │
 │   │ vault://<id> (stream,  ├ SQLCipher cache   │
 │   │  decrypt, Range)       ├ sync (pull by seq)│
 │   └────────────────────────┤ transfer queue    │
 │                            └ dedupe, thumbs    │
 └───────────┬─────────────────────────┬──────────┘
             │ signed token            │ presigned URLs
             ▼                         ▼
   Cloudflare Worker (TS) ──────►  R2 bucket (ciphertext only)
             │
             ▼
            D1 (encrypted metadata rows, devices, quota)
```

- The master key never enters JavaScript. The UI calls Rust commands and loads media through the `vault://` custom protocol.
- The app never holds R2 credentials. The Worker issues presigned URLs; bytes go directly between device and R2 (no 100 MB Worker body limit). See ADR-0002.
- Everything runs in the Cloudflare free tier: R2 10 GB, Workers 100k requests/day, D1.

## 3. Keys and encryption

See ADR-0001 and ADR-0003.

- **Master key**: random 256-bit. Encrypts all item metadata. Wrapped by:
  - each device's key, held in the OS keystore (Android Keystore, Windows DPAPI, Linux Secret Service);
  - the recovery key (24 words, printed on paper).
- **DEK**: a random key per file, stored inside that item's encrypted metadata. Encrypts the file's content and its thumbnail.
- Content encryption: a STREAM construction, as in `age`. Each 4 MiB chunk is sealed on its own with ChaCha20-Poly1305 under the DEK. The nonce is `11-byte chunk counter || last-chunk flag`. Any chunk decrypts without its predecessors, so videos can seek, and reordered or truncated chunks fail to authenticate. (secretstream was rejected because its state chains through every chunk; see `specs/001-p0-risk-spikes/research.md` R1.)
- No account password. Losing every device and the recovery key loses the data. This is accepted.
- The server learns only object ids (random UUIDs), approximate sizes (no padding), and change sequence numbers.

## 4. Devices

- **First device**: registers with a one-time setup secret set in the Worker's environment at deploy time.
- **Pairing**: the new device shows a QR code. An existing device scans it, signs the new device's Ed25519 public key, registers it with the Worker, and sends the master key over an X25519 channel.
- **Auth**: a device signs a Worker challenge and receives a short-lived token (~15 min).
- **Revocation**: from any other device. The Worker drops the device, so it can no longer get presigned URLs. Revocation is automatic.
- **Key rotation**: optional and confirmed by the user after a revocation. Generates a new master key, re-encrypts all metadata (and therefore every DEK), issues a new recovery key, and sends the new key to the remaining devices. Because each file has its own DEK, content is not re-encrypted.

## 5. App lock

Modelled on Telegram's passcode lock, but the lock is cryptographic, not just a screen over the content.

- PIN or password, plus fingerprint/face where available. On Linux, the PIN goes through Argon2id to wrap the device key.
- Auto-lock after a configurable idle time and when the app goes to the background.
- Content is blurred in the app switcher. Android sets `FLAG_SECURE` to block screenshots.
- After N wrong attempts, the local cache is wiped. Cloud data is never touched.
- **Locking** zeroizes the master key in memory and closes the SQLCipher database. **Unlocking** unwraps the key from the keystore.
- Temporary share-out files are deleted on lock.

## 6. Local cache

- Metadata lives in SQLite encrypted with SQLCipher, keyed by a key derived from the master key.
- Thumbnails and pinned-offline files are kept as the same ciphertext stored in R2 and decrypted only on view.
- Search, filtering and duplicate detection all run against this local cache. The server cannot search.

## 7. Storage format (R2)

- One object per file, keyed by a random UUID. A separate object holds the encrypted thumbnail.
- The object body is a small header (format version, chunk size, compression flag) followed by the sealed chunks. Byte layout: `specs/001-p0-risk-spikes/contracts/chunk-format.md`.
- Compression is a whole-file decision recorded in the header. A compressed file is read whole, not by range. In practice only text-like files pass the 10% test, and those are never streamed.
- Upload: presigned R2 multipart upload, resumable.
- Read: presigned GET with `Range`, for seeking.

## 8. Metadata and sync (D1)

Sync is cloud-first: the cloud is the source of truth.

- `items(id, seq, encrypted_meta, object_key, size, deleted)`. `encrypted_meta` holds the name, folder, tags, MIME type, DEK, content hash and perceptual hash.
- `seq` increases monotonically across the whole table. Devices pull `WHERE seq > cursor`.
- There is no realtime push. Devices pull when the app opens or returns to the foreground, and periodically while it is open.
- Conflicts are resolved last-writer-wins per item. Conflicts only arise when two devices rename or move the same item.
- An item's D1 row is written only after its object upload has completed, so no row points at a missing object.
- Organization: folders and tags, plus a time-ordered Media grid for images and videos.

## 9. Quota

- The Worker sums `size` in D1 and refuses presigned upload URLs once the total exceeds 9.5 GB (0.5 GB buffer under the 10 GB free tier).
- Items in Trash count toward the quota. Trash keeps items for 30 days, and the app has an "Empty trash now" action.
- The app shows usage and warns at 80%.

## 10. Transfers

See ADR-0005. Every upload and download runs in the background and never blocks the UI.

- The queue lives in Rust and is persisted in SQLite, so it survives restarts. Uploads resume through R2 multipart.
- Concurrency: 2 files at a time, 4 parts per file.
- A file appears in its folder immediately with an "uploading" state.
- Duplicate checks run before a file is queued.
- A running transfer holds only that file's DEK, so locking the app does not stop it.
- Queued uploads keep their DEKs sealed by a **Transfer Key**: a device-bound OS keystore key that needs no user authentication. The queue store sits apart from the SQLCipher cache, so a process the system restarts while the app is locked can still encrypt and upload. A DEK leaves the queue store once its upload completes or is aborted. This is acceptable because the source file of an upload is already plaintext on the device. Downloads need no key: pinned files are stored as the same ciphertext held in R2.
- **Android**: transfers run in a foreground service with a silent, low-priority progress notification shown only while work is queued (the `dataSync` type is limited to about 6 h/day on Android 15+). Uploads run only on unmetered networks (Wi-Fi).
- **Desktop**: the app stays resident. Closing the window hides it and only Quit exits. A tray icon is added where the system has a tray (stock GNOME has none). A single-instance plugin brings the existing window back when the app is relaunched.
- Viewing does not use the queue. The queue covers uploads, pin-offline and "Save to…".

## 11. Viewing and share-out

- `vault://<id>` is served by Rust. It decrypts as a stream, supports `Range`, and writes no plaintext to disk.
- "Open with…" and "Share to…" write a temp file into the app's private cache. These files are deleted on lock or restart.
- "Save to…" is a deliberate export and is not deleted.
- Files leave the vault only when the user explicitly asks.

## 12. Compression

Files are always compressed before they are encrypted.

| Phase | What | Notes |
|---|---|---|
| P1 | zstd, automatic | Try the first chunk and keep compression only if it saves more than 10%. Helps text, CSV, JSON and code. Does almost nothing for JPEG, MP4 or Office files. |
| P4 | JPEG → JPEG XL lossless (~20%, byte-exact reversible); PNG → lossless WebP/JXL | Only for files the user uploads, not downloaded social media. Requires cross-compiling `libjxl` for Android. |
| P4 | Lossy image/video ("Save space" toggle at upload) | Default is "Keep original". Never automatic. Desktop uses ffmpeg; Android uses Media3 Transformer through a Kotlin plugin. |

## 13. Duplicate detection

All hashing and comparison run on the device. Hashes live only inside `encrypted_meta`; no hash is exposed to the server.

- **Exact duplicates**: BLAKE3 of the plaintext, checked locally before upload. Two devices uploading the same file at the same moment can still leave a duplicate; the cleanup screen catches it.
- **Near duplicates (images)**: 64-bit pHash, Hamming distance ≤ 8 by default (configurable). Comparison also checks the 8 rotation/mirror variants. Crops are not detected. Pairwise comparison over the local cache is fast enough (about 50M popcounts for 10k images). Hashes are computed while thumbnails are generated.
- **On upload**: show both images side by side with *Skip* / *Keep both* / *Replace with higher resolution*.
- **"Clean up duplicates" screen**: groups clusters across the library and suggests keeping the highest-resolution copy. Removed copies go to Trash. Nothing is ever deleted automatically.
- Downloaded social media goes through the same checks.
- **Videos**: exact duplicates in P1. Near duplicates (duration plus pHash of sampled frames) in P4.

## 14. Downloader (personal build only)

See ADR-0004. Behind the cargo feature `downloader`, or in a private repo. Absent from any public build.

- **Desktop**: sidecar binaries `gallery-dl` and `yt-dlp`, with cookies taken from the local browser (`--cookies-from-browser`). Cookies never sync.
- **Profile links**: list the posts (`--simulate --dump-json`) and show a grid to choose from.
- **Single-post links**: download automatically.
- **Android**: "Share to Vaulty" puts the link into an `inbox` table in D1, encrypted with the master key. The desktop picks it up when it is running.
- **Output**: downloaded files are encrypted and uploaded to `Downloads/<platform>`.
- **Breakage**: the desktop checks for new tool releases weekly and whenever a job fails. It installs a release from official GitHub Releases only if the SHA256 matches. Failed jobs stay in the inbox with the error and a Retry button.
- **Account risk**: using real session cookies may get the account flagged. A secondary account is advised.

## 15. Backup

The R2 bucket is the only copy of the data, so backup protects against losing the Cloudflare account or deleting the bucket.

- Desktop "Export vault" copies the encrypted objects and a dump of the encrypted D1 rows to a folder, such as an external drive.
- Exports are incremental: each run copies only what is new.
- Restore requires the recovery key.
- The app reminds the user monthly.

## 16. Platforms and distribution

- Android: a self-signed APK, sideloaded.
- Desktop: `.rpm` and AppImage for Linux, `.msi` for Windows.
- The Tauri updater (signed) comes later.

## 17. Repository layout

```
crates/vault-core   format, crypto, sync, dedupe — no Tauri dependency, testable alone
crates/downloader   cargo feature `downloader`; personal build only
apps/tauri          desktop + Android app (Svelte 5 + TS frontend, Rust backend)
worker/             Cloudflare Worker (TypeScript): auth, presign, D1
docs/               design.md, adr/
```

## 18. Phases

- **P0 — spikes** (de-risk before building on them):
  1. `vault://` custom protocol with `Range` video playback on Android WebView
  2. Biometric unlock + Android Keystore key wrapping
  3. Linux Secret Service on Fedora; Windows DPAPI
  4. Presigned R2 multipart upload from Rust, resumable
  5. Android foreground service for transfers (Kotlin plugin), Wi-Fi-only constraint
- **P1 — core vault**: QR pairing, recovery key, E2EE chunked format, upload/view/download, folders and tags, thumbnails, app lock, pull sync, transfer queue, zstd, exact dedupe, quota, Trash.
- **P2 — downloader**: desktop sidecars, inbox, Android share-to-inbox.
- **P3**: near-duplicate image cleanup (pHash), vault export/backup.
- **P4**: JXL/WebP lossless, lossy "Save space", near-duplicate videos.
