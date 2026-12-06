---

description: "Task list for P0 Risk Spikes"
---

# Tasks: P0 Risk Spikes

**Input**: Design documents from `/specs/001-p0-risk-spikes/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Included only where the design asks for them. The `stream-format` crate is test-first (constitution VII, [chunk-format.md](contracts/chunk-format.md) F1–F7). The plan also asks for Worker contract tests and unit tests for the non-trivial range, session and key logic. Everything else is proven by the manual quickstart runs.

**Organization**: one phase per spike (user story), in the plan's **execution order**: US1 → US4 → US2 → US3 → US5. US4 comes before US2 because US2 reuses the `r2-upload` crate and the Worker. US6 (findings) is a "record finding" task at the end of each phase plus a final close-out.

**Who runs it**:
- Tasks marked **(Owner)** need the Owner's hands: `sudo`, the phone, the Cloudflare dashboard, or a reboot.
- Tasks marked **(conditional)** are built only if the primary approach fails its quickstart run.
- All other tasks can go to Pi workers through `room-dispatch`.

All code lives under `spikes/` and is throwaway (FR-020).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1–US6 from spec.md

---

## Phase 1: Setup

**Purpose**: workspace, toolchain, findings skeleton

- [X] T001 Create the throwaway spike workspace:
  - `spikes/Cargo.toml`: a virtual workspace (`resolver = "3"`) whose only member for now is `stream-format`. Cargo refuses a workspace with no members or with a member that does not exist yet, so each later task adds its own crate (`assetgen`, `r2-upload`, `keystore-desktop`, `app/src-tauri`) when it creates it.
  - `spikes/stream-format/`: an empty library crate (`Cargo.toml`, plus a `src/lib.rs` with only a crate doc comment) so the workspace builds. T008–T011 fill it in.
  - `spikes/pnpm-workspace.yaml`: packages `app` and `worker`.
  - `spikes/.gitignore`: `target/`, `node_modules/`, `assets/`, `*.session.json`.
  - `spikes/README.md`: says the code is throwaway, not for P1, and links `specs/001-p0-risk-spikes/findings.md`.
- [X] T002 (Owner) Install the prerequisites from quickstart.md §0 and add `ffmpeg` (`sudo dnf install ffmpeg-free`) for test video generation. Record the tool versions under "Environment" in `specs/001-p0-risk-spikes/findings.md`.
- [X] T003 [P] Create `specs/001-p0-risk-spikes/findings.md` with one section per spike, S1–S5. Each section carries the fields `data-model.md` defines for `Spike Finding.spike`, `.outcome`, `.approach_tried`, `.approach_for_p1`, `.fallback`, `.environment`, `.repro_steps`, `.evidence`, `.design_impact` and `.timebox_used`, plus a closing "Proposed design changes" section.

---

## Phase 2: Foundational

**Purpose**: the Worker skeleton, the bucket, the Tauri app shell that several spikes share, and the real AGENTS.md commands

**⚠️ CRITICAL**: US1 needs T006. US4 and US2 need T004 and T005.

- [ ] T004 [P] Scaffold the Worker:
  - `spikes/worker/package.json`: typescript, `aws4fetch`, vitest with `@cloudflare/vitest-pool-workers`, and the scripts `test` and `deploy`.
  - `spikes/worker/wrangler.toml`: R2 binding `BUCKET` → `vaulty-spike`.
  - `spikes/worker/tsconfig.json`.
  - `spikes/worker/src/index.ts`: returns 401 for every route without the bearer token, per contracts/spike-worker-api.md.
- [ ] T005 [P] (Owner) Create the R2 bucket `vaulty-spike` and a bucket-scoped R2 API token, then set the Worker secrets `SPIKE_TOKEN`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_ACCOUNT_ID` (quickstart.md §0).
- [ ] T006 Scaffold the Tauri v2 app in `spikes/app/`: a minimal TypeScript UI with three tabs (Video, Upload, Unlock), the Rust backend in `spikes/app/src-tauri/`, and Android initialized with `cargo tauri android init`, which generates `spikes/app/src-tauri/gen/android/`. Add `app/src-tauri` to the members in `spikes/Cargo.toml`. Depends on T001 and T002.

- [ ] T007 Replace the TODO lines under "Commands" in `AGENTS.md` with the Install, Test, Lint and Typecheck commands from plan.md ("AGENTS.md commands"). Depends on T004 and T006, because the commands call `spikes/worker` and `spikes/app`.
**Checkpoint**: `cargo tauri dev` opens an empty three-tab app on Linux, and `pnpm -C spikes/worker test` runs.

---

## Phase 3: User Story 1 — Encrypted video play and seek (Priority: P1) 🎯 MVP

**Goal**: a 500 MB encrypted video plays and seeks on Android and Linux, with no plaintext on disk.

**Independent Test**: quickstart.md §2. Pass means SC-002 (10 seeks, each resuming in ≤ 2 s) and SC-003 (0 marker hits).

### Tests (write first, they must fail)

- [ ] T008 [P] [US1] Write tests F1–F5 and F7 from contracts/chunk-format.md (round-trip sizes, bit flip, truncation, reorder, appended chunk, wrong DEK) in `spikes/stream-format/tests/format.rs`.
- [ ] T009 [P] [US1] Write test F6 from contracts/chunk-format.md (`read_range` inside one chunk, across chunks, to EOF, inside the final short chunk; assert only the touched chunks are decrypted) in `spikes/stream-format/tests/range.rs`.

### Implementation

- [ ] T010 [US1] Implement the header and STREAM encrypt/decrypt in `spikes/stream-format/src/lib.rs`: magic `VLT0`, version, `chunk_log2 = 22`, header as associated data, nonce = 11-byte counter ‖ last flag, ChaCha20-Poly1305. Done when T008 passes.
- [ ] T011 [US1] Implement `read_range(start, end)` and the range mapping (`chunk(p)`, `ct_offset(i)`) in `spikes/stream-format/src/lib.rs`, decrypting only the chunks the range touches. Done when T009 passes.
- [ ] T012 [P] [US1] Implement the `assetgen` CLI in `spikes/assetgen/src/main.rs`:
  - `video --size 500M`: shells out to `ffmpeg` (testsrc2, with the hex marker written into the `comment` metadata).
  - `file --size 300M`: random bytes with the marker at known offsets.
  - Both encrypt with `stream-format` and write the ciphertext, the DEK, the marker and the plaintext SHA-256, as `data-model.md` defines for `Test Media Asset.plaintext file`, `.marker`, `.DEK`, `.ciphertext` and `.plaintext SHA-256`.
- [ ] T013 [US1] Implement the decrypting range responder in `spikes/app/src-tauri/src/media.rs`, covering every row of the request table in contracts/media-channel.md: 200 / 206 / suffix range / 416 / 404, plus abort on a tamper. Set `Cache-Control: no-store`, and log each request as described under "Instrumentation". Unit-test the table in the same file.
- [ ] T014 [US1] Register transport A, an asynchronous URI scheme protocol `vault` routed to `media.rs`, in `spikes/app/src-tauri/src/lib.rs`. Add a command that returns the platform URL (`vault://localhost/v/{id}` or `http://vault.localhost/v/{id}`).
- [ ] T015 [US1] Build the Video tab in `spikes/app/src/video.ts`: an asset picker, a transport toggle, a `<video>` element, a "seek to random position" button that shows the time to resume playback, and a request-log view.
- [ ] T016 [US1] (Owner) Run quickstart.md §2 on Linux with transport A, and record the evidence in findings.md S1.
- [ ] T017 [US1] (Owner) Run quickstart.md §2 on Android with transport A, and record the evidence in findings.md S1.
- [ ] T018 [US1] (conditional: A failed in T016 or T017) Implement transport B in `spikes/app/src-tauri/src/loopback.rs`: bind 127.0.0.1 on a random port, put a per-session 32-byte hex token in the path, reuse `media.rs`, and return 404 for a bad token. Rerun the failing platform.
- [ ] T019 [US1] Record finding S1 in findings.md: the transport that passed on each platform, plus `Spike Finding.design_impact` (`docs/design.md` §2 and §11) if transport A failed anywhere.

**Checkpoint**: S1 is recorded, and the format crate's tests pass (`cargo test --manifest-path spikes/Cargo.toml`).

---

## Phase 4: User Story 4 — Resumable R2 upload (Priority: P4; runs before US2)

**Goal**: an interrupted 300 MB upload resumes without re-sending finished parts, and the stored object is byte-identical.

**Independent Test**: quickstart.md §3. Pass means SC-006, the re-sign works, and abort cleans up.

- [ ] T020 [P] [US4] Implement the Worker routes from contracts/spike-worker-api.md in `spikes/worker/src/index.ts`:
  - `/mpu/create`: the Worker generates the UUID key.
  - `/mpu/sign`: aws4fetch SigV4, 3600 s default, overridable for tests, host-only signing, no checksum headers.
  - `/mpu/part`: proxy fallback.
  - `/mpu/complete`: idempotent.
  - `/mpu/abort`.
  - Error codes as the contract lists them.
- [ ] T021 [P] [US4] Write the Worker contract tests from contracts/spike-worker-api.md ("Contract tests") in `spikes/worker/test/mpu.test.ts`.
- [ ] T022 [US4] Implement the `r2-upload` library in `spikes/r2-upload/src/lib.rs`. The upload session is a JSON file holding `data-model.md` `Upload Session.object_key`, `.upload_id`, `.part_size` (8 MiB), `.total_size`, `.parts` and `.state`, following the transitions and rules listed there:
  - resume uploads only the missing parts;
  - completing sends the sorted parts and never re-uploads;
  - an expired URL or a 403 triggers a re-sign;
  - pause on a stop signal;
  - transport is `presigned` or `proxy`.

  Unit-test the missing-parts logic and the state transitions with a fake transport in the same file.
- [ ] T023 [US4] Implement the `r2-upload` CLI in `spikes/r2-upload/src/main.rs`: `start <file>`, `resume <session>`, `abort <session>` and `status <session>`, with the flags `--transport presigned|proxy` and `--sign-expiry <s>`. It reads the Worker URL and token from the environment.
- [ ] T024 [US4] (Owner) Deploy the Worker (`pnpm -C spikes/worker deploy`), run quickstart.md §3 (presigned transport first, proxy if signing fails), and record finding S4 in findings.md.

**Checkpoint**: S4 is recorded, and the library is ready for US2.

---

## Phase 5: User Story 2 — Background upload while locked, Wi-Fi only (Priority: P2)

**Goal**: a 300 MB upload finishes with the app backgrounded and locked for 10+ minutes, pauses on mobile data, and resumes on Wi-Fi.

**Independent Test**: quickstart.md §4. Pass means SC-004 and SC-005, the Master Key is not held while locked, and the upload survives the process being killed.

- [ ] T025 [US2] Add lock state to `spikes/app/src-tauri/src/lock.rs`. Lock on background, or on demand, zeroizes the in-memory test Master Key. A debug command reports "Master Key held: yes/no".
- [ ] T026 [US2] Implement the queue store in `spikes/app/src-tauri/src/queue.rs`. Each queued entry holds an upload session plus a DEK sealed by the Transfer Key, per `data-model.md` `Transfer Key and queued DEK.Transfer Key` and `.queued entry`. Remove the DEK when the session reaches `completed` or `aborted`. Unit-test seal, unseal and removal in the same file.
- [ ] T027 [P] [US2] Create the Transfer Key in the Kotlin class `spikes/app/src-tauri/gen/android/app/src/main/java/app/vaulty/spike/TransferKey.kt`: Android Keystore AES-GCM, non-exportable, no user-auth requirement, with `seal(dek)` and `unseal(blob)`. It is callable from the JobService directly, and from the Tauri side through a small plugin command, which `queue.rs` uses at enqueue time. A restarted process has no Tauri runtime, so the JobService must not depend on the plugin bridge.
- [ ] T028 [US2] Add a JNI entry `runTransfers(queuePath, deks)` in `spikes/app/src-tauri/src/transfer_jni.rs`. It needs no Tauri runtime. `deks` holds the unsealed DEKs, keyed by object key, passed in from Kotlin (`data-model.md` Transfer Key rules). It drives `r2-upload` over the queue and stops cleanly when signalled.
- [ ] T029 [US2] Implement the UIDT job in `spikes/app/src-tauri/gen/android/app/src/main/java/app/vaulty/spike/UploadJobService.kt`, with the manifest entries in `spikes/app/src-tauri/gen/android/app/src/main/AndroidManifest.xml`:
  - `setUserInitiated(true)`, permission `RUN_USER_INITIATED_JOBS`;
  - a `NET_CAPABILITY_NOT_METERED` network request, `setEstimatedNetworkBytes`;
  - a silent, low-priority progress notification;
  - `onStartJob` reads the queue, unseals each DEK with `TransferKey.unseal`, and calls `runTransfers(queuePath, deks)` on a worker thread;
  - `onStopJob` signals a pause.
- [ ] T030 [US2] Build the Upload tab in `spikes/app/src/upload.ts`: pick a generated file, enqueue it (scheduling the UIDT job while the app is visible), show progress, and show the "Master Key held" debug panel.
- [ ] T031 [US2] (Owner) Run quickstart.md §4: background and lock, the Wi-Fi/mobile toggle, `am kill`, the hash compare, the notification check, and one run with notification permission denied. Record finding S2, including whether the Android 15+ time budget was observed.
- [ ] T032 [US2] (conditional: UIDT failed in T031) Implement a WorkManager fallback in `spikes/app/src-tauri/gen/android/app/src/main/java/app/vaulty/spike/UploadWorker.kt`: `setForeground` with type `dataSync` and the `UNMETERED` constraint. Rerun quickstart.md §4 and update S2.

**Checkpoint**: S2 is recorded.

---

## Phase 6: User Story 3 — Biometric and PIN unlock on Android (Priority: P3)

**Goal**: a fingerprint, or a PIN, recovers the same test key, and the biometric release is cryptographically gated.

**Independent Test**: quickstart.md §5. Pass means SC-007, and the enrollment-change behaviour is recorded.

- [ ] T033 [P] [US3] (read-only investigation) Read the Android source of `tauri-plugin-biometric` `biometricCipher` and record in findings.md S3 whether its key uses `setUserAuthenticationRequired(true)` with `BIOMETRIC_STRONG`, how it handles enrollment invalidation, and whether the key is non-exportable and held in secure hardware (`KeyInfo.getSecurityLevel` or `isInsideSecureHardware`). Covers spec US3 scenario 5.
- [ ] T034 [US3] Implement the wrap and unwrap paths in `spikes/app/src-tauri/src/unlock.rs`, per `data-model.md` `Wrapped Test Key.test_master_key` and `.wrap_biometric` (via `biometricCipher`), `.wrap_pin` (Argon2id KEK, with the parameters recorded) and `.failed_pin_attempts`. Expose a key-fingerprint hash, never the key itself. Unit-test the PIN wrap and unwrap and the wrong-PIN counting in the same file.
- [ ] T035 [US3] Build the Unlock tab in `spikes/app/src/unlock.ts`: set up both wraps, unlock by fingerprint or by PIN, and show the key-fingerprint hash and the failed-attempt counter.
- [ ] T036 [US3] (Owner) Run quickstart.md §5: 10 fingerprint unlocks, 10 PIN unlocks, a wrong PIN, and an enrollment change. Record finding S3.
- [ ] T037 [US3] (conditional: T033 or T036 shows a UI-only gate) Implement the `CryptoObject` fallback in the Kotlin plugin `spikes/app/src-tauri/gen/android/app/src/main/java/app/vaulty/spike/BiometricKey.kt`: a Keystore AES-GCM key with `setUserAuthenticationRequired(true)` and `BIOMETRIC_STRONG`, used through `BiometricPrompt`. Point `unlock.rs` at it, rerun quickstart.md §5, and update S3.

**Checkpoint**: S3 is recorded.

---

## Phase 7: User Story 5 — Linux credential store (Priority: P5)

**Goal**: a wrapped device key survives an app restart and a reboot on Fedora. With no keyring, the CLI fails clearly.

**Independent Test**: quickstart.md §6. Pass means SC-008 and FR-017.

- [ ] T038 [P] [US5] Implement the `keystore-desktop` CLI in `spikes/keystore-desktop/src/main.rs` with `store` and `get`, using `keyring` v3 with its pure-Rust Secret Service backend. Wrap the test key per `data-model.md` `Wrapped Test Key.wrap_desktop`. When the store is unavailable, exit non-zero with a clear message and never write the key anywhere else.
- [ ] T039 [US5] (Owner) Run quickstart.md §6: restart, reboot, no keyring, second user. Record finding S5.

**Checkpoint**: S5 is recorded.

---

## Phase 8: User Story 6 — Findings close-out (Priority: P1) and cleanup

- [ ] T040 [US6] Check `specs/001-p0-risk-spikes/findings.md`: every section S1–S5 has every required `data-model.md` `Spike Finding` field filled in, and at most one finding has no `approach_for_p1` (SC-001).
- [ ] T041 [US6] Write "Proposed design changes" in `specs/001-p0-risk-spikes/findings.md`. For each no-go or conditional finding, give the exact edit to `docs/design.md`, the ADRs or the constitution, so the Owner can decide each in one review (SC-009, FR-019).
- [ ] T042 (Owner) Delete the test objects and any incomplete uploads in `vaulty-spike` (`r2-upload abort`, or `wrangler r2 object delete`). Decide whether P1 keeps the bucket.

---

## Dependencies & Execution Order

- **Setup**: T001 first. T002 (Owner) blocks T006 and every Android or Tauri build. T003 is independent.
- **Foundational**: T004 and T005 block US4. T006 blocks US1, US2 and US3. T007 (AGENTS.md commands) runs after T004 and T006, before any task is dispatched to a worker.
- **US1**: T008, T009 → T010 → T011 → T013 → T014 → T015 → T016 and T017 → (T018) → T019. T012 needs T010 and can run alongside T013–T015.
- **US4**: T020 and T021 are parallel. T022 needs T010 (it uploads `stream-format` ciphertext). T023 needs T022. T024 needs T005, T020 and T023.
- **US2**: needs US4 (T022, and the Worker deployed in T024) and T006. T025, T026 and T027 can start together. T028 needs T026. T029 needs T027 and T028. T030 needs T029. Then T031, then (T032).
- **US3**: needs T006 only, so it can run alongside US4 and US2. T033 and T034 run in parallel, then T035 → T036 → (T037).
- **US5**: needs T001 only, so it can run at any time after setup.
- **US6**: T040 and T041 come after all five findings are recorded. T042 comes last.

### Parallel opportunities

- After T001: T003, T004 and T038 (US5) can run at once.
- US1 tests: T008 and T009 together.
- US4: T020 and T021 together.
- US2: T025, T026 and T027 together.
- US3 can run beside US4 and US2. Its T033 read-only investigation can start as soon as T006 is done.

### Parallel example: US2

```text
room-dispatch start T025 ... (lock.rs)
room-dispatch start T026 ... (queue.rs)
room-dispatch start T027 ... (TransferKey.kt)
```

(At most 3 concurrent workers, per the room playbook.)

## Implementation Strategy

1. **MVP = Phase 1, Phase 2 and US1.** Video seeking is the highest-risk assumption. If S1 is no-go even with the loopback fallback, stop and revisit the viewing design before spending on the rest.
2. Then US4 → US2, which share the upload path. US3 and US5 fill the gaps in parallel.
3. Each spike is timeboxed to about 1–2 days. An overrun is recorded as `conditional` or `no-go` (`data-model.md` `Spike Finding.timebox_used`).
4. Close out with US6. The proposed design changes go to the Owner before `/speckit-specify` for P1.

## Notes

- Acceptance checks for `room-dispatch --check`:
  - format: `cargo test --manifest-path spikes/Cargo.toml -p stream-format`
  - Worker: `pnpm -C spikes/worker test`
  - other Rust units: `cargo test --manifest-path spikes/Cargo.toml -p <crate>`

  Owner tasks have no automated check. Their acceptance is the quickstart run plus the recorded finding.
- Conditional tasks stay unchecked and are marked "not needed" in the finding if the primary approach passes.
