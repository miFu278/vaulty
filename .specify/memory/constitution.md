<!--
Sync Impact Report
- Version change: 1.0.0 → 1.1.0 (MINOR: constraint guidance materially changed)
- Modified sections: Security & Platform Constraints
  - Content encryption: secretstream → seekable STREAM construction (research R1)
  - Added: Transfer Key for queued upload DEKs (research R7)
- Principles: unchanged
- Recorded in: docs/design.md §3, §7, §10; ADR-0001; ADR-0005
- Deferred TODOs: none
-->

# Vaulty Constitution

## Core Principles

### I. Zero-Knowledge Encryption

- Plaintext file content, metadata (names, folders, tags, MIME types), content hashes,
  perceptual hashes and keys MUST NOT leave a Device unencrypted.
- The server (Worker, D1, R2) MUST see only random object ids, approximate sizes and
  change sequence numbers. No server-readable column may hold a hash or name.
- All cryptography MUST live in the Rust core. The Master Key and DEKs MUST NOT cross
  into JavaScript.
- Each Item MUST have its own DEK. The Master Key encrypts metadata only.

Rationale: the vault's value is that a leak of Cloudflare credentials reveals nothing
(ADR-0001).

### II. Real Lock, No Stray Plaintext

- Locking MUST zeroize the Master Key in memory and close the encrypted local cache.
  Unlocking MUST unwrap the key from the OS keystore.
- The local cache (metadata, thumbnails, pinned-offline files) MUST be encrypted at rest.
- Decrypted bytes MUST NOT be written to disk, except by an explicit Share-out the Owner
  triggers. Share-out temp files MUST be deleted on lock or restart.

Rationale: a lock screen over a key that is still held is not security.

### III. Cloud Is the Single Source of Truth

- The cloud copy is authoritative. Devices are caches that pull changes by sequence number.
- The Worker MUST write an Item's D1 row only after its object exists in R2.
- The system MUST run within the Cloudflare free tier. The Worker MUST refuse uploads once
  the Vault exceeds the 9.5 GB Quota, Trash included.
- Devices MUST NOT hold R2 credentials. They receive only presigned URLs (ADR-0002).

Rationale: one owner and two-plus devices need predictable sync, not distributed merging.

### IV. Never Block the Owner

- Every upload and download MUST run in the persistent background Transfer queue and MUST
  survive app restarts.
- No user interaction may wait on a Transfer. Viewing streams through `vault://` and does
  not use the queue.
- A Transfer MUST hold only its Item's DEK, so locking does not stop it (ADR-0005).

Rationale: the Owner's normal use must stay fluid while large media moves.

### V. Never Destroy Data Silently

- Duplicate detection and cleanup MUST only suggest. Nothing is deleted without the Owner's
  explicit action.
- Deleting an Item MUST move it to Trash for 30 days before permanent removal.
- Wiping a Device's local cache (e.g. after failed unlock attempts) MUST NOT touch cloud data.

Rationale: the cloud is the only copy, and some losses cannot be undone.

### VI. Separable, Testable Core

- `crates/vault-core` (format, crypto, sync, dedupe) MUST NOT depend on Tauri and MUST be
  testable on its own.
- The downloader MUST sit behind the cargo feature `downloader`, or in a private repo. Public
  builds MUST NOT contain it (ADR-0004).
- Public builds are single-owner and self-hosted. Multi-tenant code MUST NOT be added until
  an ADR decides it.

Rationale: keeps a public release possible without surgery, and keeps the core verifiable.

### VII. Test-First Core, Spike Before Build (NON-NEGOTIABLE)

- Behaviour in `vault-core` MUST be test-first: the test fails before the change and passes
  after.
- Crypto and format code MUST have round-trip tests and tamper tests. A modified, truncated
  or reordered chunk MUST fail to decrypt.
- Sync and dedupe code MUST have behaviour tests that use concrete scenarios (concurrent
  rename, exact and near duplicates).
- Every P0 risk in the design MUST be proven by a working spike before feature work builds
  on it.

Rationale: a silent crypto or sync bug destroys trust in the only copy of the data.

### VIII. Simplicity

- Make the smallest change that fits `docs/design.md`. Every changed line MUST trace to the
  task.
- No speculative features: no realtime sync, no i18n framework, no multi-tenant support,
  and nothing past the current phase.

Rationale: a one-owner tool stays maintainable only if it stays small.

## Security & Platform Constraints

- Content encryption: STREAM construction, with each 4 MiB chunk sealed independently by
  ChaCha20-Poly1305 and the nonce = chunk counter || last-chunk flag, so chunks are seekable
  and tamper-evident. Files are compressed whole (zstd) before encryption when that saves more
  than 10%.
- Queued upload DEKs are sealed by a device-bound Transfer Key (OS keystore, no user auth),
  kept apart from the encrypted cache, and dropped when their upload completes or aborts.
- Device identity: one Ed25519 key per Device, short-lived tokens from signed challenges,
  Pairing by QR over X25519, no account password (ADR-0003).
- Targets: Linux and Windows desktop, Android. Stack: Tauri v2, Svelte 5 + TypeScript,
  Rust core, TypeScript Worker.
- Android: uploads run only on unmetered networks, under a foreground service. `FLAG_SECURE`
  is set.
- UI language is English only.
- Third-party binaries fetched at runtime (`gallery-dl`, `yt-dlp`) MUST come from official
  releases and match a published SHA256.

## Development Workflow & Quality Gates

- Implementation goes through `room-dispatch` to Pi workers, as `AGENTS.md` and the room
  playbook describe. Each task carries an acceptance check that fails without the change.
- Before a task is reported done, the test, lint and typecheck commands in `AGENTS.md` MUST
  pass.
- Review MUST check the diff against Principles I, II and V for every change that touches
  keys, the cache, file I/O, deletion or the Worker API.
- Changes stay uncommitted until the Owner asks for a commit.

## Governance

- This constitution, `docs/design.md` and `docs/adr/` are the design authority. Where they
  conflict, this constitution wins until it is amended.
- Amending a principle requires an ADR that records the change and its reason, plus a
  version bump here.
- Versioning: MAJOR when a principle is removed or redefined, MINOR when a principle or
  section is added or materially expanded, PATCH for clarifications.
- Compliance: `/speckit-analyze` and code review check plans, tasks and diffs against these
  principles. Any violation needs a written justification in the plan's complexity tracking.

**Version**: 1.1.0 | **Ratified**: 2026-12-06 | **Last Amended**: 2026-12-06
