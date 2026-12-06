# Implementation Plan: P0 Risk Spikes

**Branch**: `001-p0-risk-spikes` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-p0-risk-spikes/spec.md`

## Summary

Prove five platform capabilities on the Owner's real devices before P1 builds on them, and record a go/no-go finding for each:

1. Range-served, on-the-fly-decrypted video.
2. Background upload on Android 14+, Wi-Fi only, that survives auto-lock.
3. A biometric-bound key with a PIN fallback.
4. Resumable direct-to-R2 multipart upload.
5. The Linux credential store.

Research surfaced two design changes. The Owner approved both on 2026-12-06, and they are now in `docs/design.md`, ADR-0001, ADR-0005 and constitution v1.1.0:

- The chunk format moves from `secretstream` to a seekable STREAM construction ([research R1](research.md#r1-seekable-chunk-encryption-format--design-change)).
- A device-bound Transfer Key holds the DEKs of queued uploads across a locked process restart ([R7](research.md#r7-keys-during-a-locked-background-upload--design-refinement)).

Spikes 1 and 2 each carry a pre-planned fallback channel, so a "no-go" on the first approach still yields a chosen approach.

## Technical Context

**Language/Version**: Rust 1.100 (core logic, Tauri backend); TypeScript 5 (Worker, spike UI); Kotlin (Android plugin code for spikes 2–3)

**Primary Dependencies**:
- Tauri v2: custom protocol, mobile plugins.
- `chacha20poly1305` and `argon2` (format, PIN KEK).
- `keyring` v3, pure-Rust Secret Service backend.
- `reqwest` with rustls (R2 part PUTs).
- `tauri-plugin-biometric` (`biometricCipher`).
- Android JobScheduler UIDT, with WorkManager as fallback.
- Cloudflare Workers with the R2 binding, `aws4fetch`.
- `wrangler` via `pnpm dlx`.

**Storage**:
- R2: a dedicated spike bucket `vaulty-spike`.
- Local spike state: a JSON or SQLite file per spike. No D1 in P0.

**Testing**:
- `cargo test` for the format and range-mapping crate, written test-first: round-trip, tamper, truncation, reorder, range across chunk boundaries.
- `vitest` with `@cloudflare/vitest-pool-workers` for the Worker contract.
- Device scenarios are manual runs following [quickstart.md](quickstart.md), with the evidence captured in findings.

**Target Platform**: Android 14+ (physical phone with a fingerprint sensor) and Fedora 45 desktop (GNOME, WebKitGTK 4.1). Windows is out of scope (spec Assumptions).

**Project Type**: throwaway spike workspace: a Rust library and CLIs, one Tauri v2 mobile + desktop app, and one Cloudflare Worker.

**Performance Goals**:
- A seek resumes playback in ≤ 2 s for a 500 MB video on the phone (SC-002).
- A resumed upload re-sends ≤ 1 part, i.e. 8 MiB (SC-006).

**Constraints**:
- No plaintext on disk (SC-003).
- No upload bytes over metered networks after 30 s (SC-005).
- The device never holds long-lived R2 credentials.
- Stay within the Cloudflare free tier.
- Each spike is timeboxed to about 1–2 days.

**Scale/Scope**: 5 spikes, 1 findings document, and test assets up to 500 MB that are generated, never real content.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate for P0 | Status |
|---|---|---|
| I. Zero-Knowledge Encryption | Decryption happens in Rust only; decrypted bytes never reach JS (they go to the media stack over the channel); R2 holds ciphertext; device holds no R2 credentials | ✅ Pass. MSE-in-JS rejected (R2) |
| II. Real Lock, No Stray Plaintext | No temp-file decryption; locked state holds no Master Key; plaintext-marker scan is part of acceptance | ✅ Pass. R7 keeps DEKs out of the locked SQLCipher path |
| III. Cloud Is Source of Truth | Worker completes multipart only from client-reported parts; quota and D1 out of P0 scope | ✅ Pass (not exercised beyond R2) |
| IV. Never Block the Owner | Spike 2 *is* the test of this principle | ✅ Pass |
| V. Never Destroy Data Silently | Spike bucket and synthetic data only; abort touches only spike uploads | ✅ Pass |
| VI. Separable, Testable Core | Format and range logic in a Tauri-free crate with its own tests | ✅ Pass |
| VII. Test-First, Spike Before Build | Format crate is test-first; this whole feature is the "spike before build" gate | ✅ Pass |
| VIII. Simplicity | One app for all device spikes; no D1, no device auth, no UI polish | ✅ Pass |

Post-design re-check (after Phase 1): still passes. R1 *strengthens* Principle VII, since tamper, truncation and reorder become detectable per chunk. The two ⚠ findings were approved and applied as design changes; they are not violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-p0-risk-spikes/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R8
├── data-model.md        # Phase 1: Spike Finding, chunk format, upload session, wrapped keys
├── quickstart.md        # Phase 1: how to run each spike and what "pass" looks like
├── contracts/
│   ├── chunk-format.md      # Byte layout of the seekable encrypted file
│   ├── media-channel.md     # vault:// and loopback HTTP behaviour (Range semantics)
│   └── spike-worker-api.md  # Worker endpoints for multipart presign/complete/abort
├── findings.md          # Created while running spikes (one section per spike)
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
spikes/                         # THROWAWAY. Not carried into P1 (spec FR-020)
├── README.md                   # States throwaway status and links findings.md
├── Cargo.toml                  # Workspace for the spike crates
├── stream-format/              # Rust lib: STREAM encrypt/decrypt, range→chunk mapping (test-first)
│   ├── src/lib.rs
│   └── tests/
├── assetgen/                   # Rust CLI: generate test video/file with plaintext marker, encrypt it
├── r2-upload/                  # Rust lib + CLI: resumable multipart via Worker presign (spike 4)
├── keystore-desktop/           # Rust CLI: store/retrieve wrapped key via Secret Service (spike 5)
├── app/                        # Tauri v2 app (Linux + Android), one screen per device spike
│   ├── src/                    # Minimal TS UI: video player, unlock, upload controls
│   ├── src-tauri/              # Rust: vault:// handler, loopback server, JNI transfer entry
│   └── src-tauri/gen/android/  # Kotlin: UIDT JobService, biometric fallback plugin
└── worker/                     # Cloudflare Worker (TS): multipart presign/complete/abort
    ├── src/index.ts
    ├── test/
    └── wrangler.toml
```

**Structure Decision**: everything lives under `spikes/` with its own Cargo and pnpm workspace, so nothing is mistaken for P1 code. `crates/`, `apps/` and `worker/` at the repo root stay reserved for P1, as `docs/design.md` §17 lays out. One Tauri app hosts spikes 1–3 on both platforms to avoid duplicating Android build setup. Spikes 4 and 5 run as CLIs first. Spike 2 then reuses the `r2-upload` crate inside the app.

## Execution Order

Spikes run in risk order, matching the spec's Assumptions:

1. **Toolchain and Worker**: install prerequisites, deploy the spike Worker and bucket. This unblocks spikes 4 and 2.
2. **Spike 1**: `stream-format` test-first, then `assetgen`, then the app's media channel on Linux, then on Android. Custom protocol first; loopback server if it fails.
3. **Spike 4**: `r2-upload` CLI on Linux, with interrupt and resume. Presigned parts first; Worker-proxied parts if signing fails.
4. **Spike 2**: UIDT job on the phone wrapping `r2-upload`. WorkManager fallback.
5. **Spike 3**: `biometricCipher` verification; Kotlin `CryptoObject` fallback; PIN/Argon2id path.
6. **Spike 5**: `keystore-desktop` on Fedora, including the case where the keyring is unavailable.
7. **Findings**: complete `findings.md` and list the proposed edits to the design, ADRs and constitution (R1, R7, plus anything the runs turn up).

## AGENTS.md commands (to fill when the scaffold exists)

- Install: `pnpm install` (in `spikes/`)
- Test: `cargo test --manifest-path spikes/Cargo.toml && pnpm -C spikes/worker test`
- Lint: `cargo clippy --manifest-path spikes/Cargo.toml --all-targets -- -D warnings`
- Typecheck: `pnpm -C spikes/worker exec tsc --noEmit && pnpm -C spikes/app exec tsc --noEmit`

These get written into `AGENTS.md` in the first task that creates the workspace, so `room-dispatch --check` has real commands.

## Complexity Tracking

No constitution violations to justify.
