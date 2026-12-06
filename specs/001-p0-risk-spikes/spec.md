# Feature Specification: P0 Risk Spikes

**Feature Branch**: `001-p0-risk-spikes`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "P0 risk spikes for Vaulty (see docs/design.md §18 and constitution principle VII). Prove five risky platform capabilities work before feature work builds on them, each as a minimal throwaway-quality but runnable demonstration with a pass/fail outcome: (1) a Tauri v2 custom protocol vault:// serving a decrypted-on-the-fly video with HTTP Range so the Android WebView and desktop <video> can play and seek without writing plaintext to disk; (2) biometric unlock on Android that unwraps a key held in Android Keystore, with PIN fallback; (3) storing and retrieving a wrapped device key via Linux Secret Service on Fedora and Windows DPAPI; (4) resumable presigned R2 multipart upload from Rust (upload interrupted mid-way, then resumed, object intact), presigned by a minimal Worker; (5) an Android foreground service that keeps a long upload running while the app is backgrounded and locked, restricted to unmetered (Wi-Fi) networks, with a silent progress notification. Output of P0 is a go/no-go finding per spike plus the chosen approach to carry into P1; if a spike fails, the finding names the fallback."

## Context

Phase 1 of Vaulty (the core vault) rests on five platform capabilities that the design assumes but nobody has proven on the target devices. Constitution Principle VII requires each one to be shown working before feature work builds on it. This feature delivers no end-user functionality. Its product is a set of evidence-backed **go / no-go findings** that either confirm the design or force a design change before money and time go into P1.

Each spike is a throwaway demonstration. The code is not carried into P1; the finding and the chosen approach are.

The actor in every story is the **Owner**, acting as developer and evaluator, on the Owner's own devices.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Play and seek an encrypted video without plaintext on disk (Priority: P1)

The Owner opens an encrypted test video inside the app on Android and on desktop. It plays, and the Owner can jump to any point in it. The app decrypts only the part being watched, as it is watched, and never writes decrypted video to storage.

**Why this priority**: Video viewing is central to the product, and this is the riskiest assumption: the in-app media channel has a history of not supporting partial (seekable) reads on Android. If it fails, the viewing architecture changes, and every later phase depends on that architecture.

**Independent Test**: Load a large encrypted video, play it, and seek to the start, middle and near the end on each target platform. Afterwards, scan the device storage that the app can write to for a known plaintext marker embedded in the video.

**Acceptance Scenarios**:

1. **Given** an encrypted test video of at least 500 MB stored on the device, **When** the Owner opens it on Android, **Then** playback starts and the Owner can seek to arbitrary positions, including the last 5% of the video.
2. **Given** the same video, **When** the Owner opens it in the desktop app on Linux, **Then** it plays and seeks the same way.
3. **Given** a session of playing and seeking, **When** the app's writable storage and temp locations are searched for the plaintext marker, **Then** the marker is not found.
4. **Given** a request for a byte range that crosses an encryption chunk boundary, **When** the range is served, **Then** the bytes returned equal the same range of the original plaintext.

---

### User Story 2 - Keep a long upload running while the app is backgrounded and locked (Priority: P2)

The Owner starts uploading a large file on Android, switches to another app, and the vault app locks itself. The upload keeps going and shows quiet progress in the notification area. It runs only on Wi-Fi, pauses when the phone moves to mobile data, and resumes when Wi-Fi returns.

**Why this priority**: The design promises that transfers never block the Owner (Principle IV) and that the lock is real (Principle II). Those two promises meet here: the lock discards the vault key while an upload still needs to encrypt data. Android's background limits could break this, and the fix would need native work.

**Independent Test**: Start a large upload, background and lock the app, wait, toggle Wi-Fi and mobile data, and confirm that the uploaded object is complete and correct.

**Acceptance Scenarios**:

1. **Given** an upload of at least 300 MB in progress on Wi-Fi, **When** the Owner backgrounds the app and it auto-locks, **Then** the upload continues to completion and the uploaded object is byte-identical to the source.
2. **Given** an upload in progress, **When** the device switches from Wi-Fi to mobile data only, **Then** the upload pauses within 30 seconds, and no further upload traffic goes over mobile data.
3. **Given** a paused upload, **When** Wi-Fi returns, **Then** the upload resumes without restarting from zero.
4. **Given** an upload in progress, **When** the Owner looks at the notification area, **Then** one low-priority progress notification is shown that makes no sound or vibration, and it disappears when the queue is empty.
5. **Given** the app is locked during the upload, **When** memory is inspected, or the app's state is checked through a debug hook, **Then** the vault Master Key is not held. Only the key for the file being uploaded is held.

---

### User Story 3 - Unlock a device key with fingerprint or PIN on Android (Priority: P3)

The Owner unlocks the app with a fingerprint. That unlock releases a protected device key, which then decrypts a test vault key. If the fingerprint is unavailable or fails, a PIN unlocks the same key.

**Why this priority**: The design's "real lock" depends on hardware-backed key protection gated by biometrics. If biometric gating cannot release a usable key, the lock design changes.

**Independent Test**: Wrap a test key, lock, unlock with fingerprint, then unlock with PIN instead, and confirm that both release the same test key. Then change the device's enrolled fingerprints and observe the behaviour.

**Acceptance Scenarios**:

1. **Given** a test vault key wrapped by a hardware-protected device key, **When** the Owner authenticates with a fingerprint, **Then** the test vault key is recovered correctly.
2. **Given** the same setup, **When** the Owner chooses PIN instead, **Then** the same test vault key is recovered.
3. **Given** a wrong PIN, **When** it is entered, **Then** no key is released, and the attempt is counted.
4. **Given** the Owner adds or removes a fingerprint in the device settings, **When** the app next tries biometric unlock, **Then** the outcome (key invalidated or still valid) is observed and recorded, and PIN unlock still works.
5. **Given** the device key, **When** an attempt is made to export it from the device's secure storage, **Then** the attempt fails.

---

### User Story 4 - Resume an interrupted large upload to cloud storage (Priority: P4)

The Owner uploads a large file straight to the cloud bucket using short-lived upload permissions issued by the vault's gateway. The connection drops partway through. When it comes back, the upload continues from where it stopped, and the stored object is intact.

**Why this priority**: The transfer queue and the 10 GB free-tier budget both depend on uploads resuming instead of starting over. The risk is moderate: the cloud provider documents the mechanism, but it has not been proven against this account and gateway.

**Independent Test**: Upload a large file, kill the process or the network partway through, restart, resume, and compare the stored object to the source.

**Acceptance Scenarios**:

1. **Given** a file of at least 200 MB, **When** the upload is interrupted after at least 30% has been sent and is later resumed, **Then** parts that were already sent are not sent again, and the final stored object is byte-identical to the source.
2. **Given** an upload permission that expires during a long upload, **When** the next part is sent, **Then** the client obtains a fresh permission from the gateway and carries on.
3. **Given** the gateway, **When** the client asks for upload permissions, **Then** the client never receives or stores long-lived cloud storage credentials.
4. **Given** an abandoned (never completed) upload, **When** the Owner runs cleanup, **Then** the abandoned parts are removed and stop counting against storage.

---

### User Story 5 - Store and retrieve a protected device key on desktop (Priority: P5)

On Linux (Fedora), the app stores a wrapped device key in the operating system's protected credential store and retrieves it after a restart and after a reboot. Windows is out of scope for P0.

**Why this priority**: This is needed for desktop lock and unlock. The risk is lower and well-trodden, but Linux has variations (keyring daemon not running, different desktop environments).

**Independent Test**: Store a key, restart the app, retrieve the key. Reboot, retrieve again. Then repeat with the keyring unavailable.

**Acceptance Scenarios**:

1. **Given** Fedora with the default desktop session, **When** the app stores a wrapped key and later retrieves it (after an app restart and after a reboot), **Then** the retrieved key matches the original.
2. **Given** Fedora where the credential store is unavailable or locked, **When** the app tries to store or retrieve, **Then** the app reports a clear error and does not fall back to storing the key in plaintext.
3. **Given** a different OS user account on the same machine, **When** it tries to read the stored key, **Then** it cannot.

---

### User Story 6 - Record a go/no-go finding for each spike (Priority: P1)

After each spike, the Owner has a written finding: the outcome, the evidence, the environment it was tested on, the approach chosen for P1, and the fallback if the outcome is no-go or conditional.

**Why this priority**: The findings are the actual deliverable. Without them, the spikes do not inform P1.

**Independent Test**: Read the findings document and confirm that every spike has every field filled in, with evidence that someone else could reproduce.

**Acceptance Scenarios**:

1. **Given** a completed spike, **When** its finding is recorded, **Then** it states the outcome (go, conditional go, or no-go), the reproduction steps, the device and OS versions, the approach for P1, and the fallback.
2. **Given** a no-go or conditional finding, **When** it would change the design, **Then** the Owner is told which part of `docs/design.md` or which ADR has to change.

### Edge Cases

- A video request without a byte range, or with a range past the end of the file, or several requests for different ranges at once (players often open several connections).
- A seek into the middle of an encryption chunk, or onto the final short chunk.
- Android kills the background service under memory pressure, or Doze or battery saver kicks in during a long upload.
- The Owner has denied notification permission. The upload must still run, and the effect on the progress notification is recorded.
- The background-transfer daily time budget on newer Android versions is exhausted during a long upload.
- The device has no biometric hardware, or no fingerprint is enrolled.
- The Linux session has no credential store daemon (for example a minimal or headless session), or a non-GNOME desktop.
- The network drops during the final "complete upload" step itself.
- Two uploads of the same file are started at once. Out of scope for P0: in P1, exact-duplicate checks run before a file is queued.
- Clock skew on the device makes short-lived upload permissions appear expired.

## Requirements *(mandatory)*

### Functional Requirements

**Spike 1: Encrypted media streaming**

- **FR-001**: The demonstration MUST serve an encrypted video to the app's built-in media player through an in-app channel that supports partial (byte-range) reads, on Android and on Linux desktop.
- **FR-002**: Each read MUST be decrypted on the fly from the encrypted file, using the chunked encryption format described in the design (4 MB chunks).
- **FR-003**: Decrypted bytes MUST NOT be written to persistent or temporary storage at any point.
- **FR-004**: A byte range that crosses chunk boundaries MUST return exactly the matching plaintext bytes.

**Spike 2: Background transfer on Android**

- **FR-005**: The demonstration MUST keep an upload running after the app is backgrounded and has locked itself.
- **FR-006**: Uploads MUST run only on unmetered networks. They MUST pause when only a metered network is available and resume when an unmetered one returns.
- **FR-007**: While work is queued, one silent, low-priority progress notification MUST be shown. It MUST be removed when the queue is empty.
- **FR-008**: While locked, the app MUST NOT hold the vault Master Key. A running transfer holds only that file's key. Queued file keys are protected by a device-bound Transfer Key that needs no user authentication, so a restarted upload never needs the Master Key.

**Spike 3: Biometric key unlock on Android**

- **FR-009**: The demonstration MUST protect a device key with hardware-backed secure storage, releasable only after biometric authentication.
- **FR-010**: A PIN MUST be able to recover the same wrapped test key when biometrics are unavailable or declined.
- **FR-011**: The behaviour when biometric enrollment changes MUST be observed and recorded.

**Spike 4: Resumable cloud upload**

- **FR-012**: A minimal gateway MUST issue short-lived, per-part upload permissions. The client MUST never hold long-lived storage credentials.
- **FR-013**: An interrupted upload MUST resume without re-sending parts that were already accepted, including across a process restart.
- **FR-014**: The client MUST obtain fresh permissions when they expire mid-upload.
- **FR-015**: Abandoned, never-completed uploads MUST be cleanable so they stop using storage.

**Spike 5: Desktop credential storage**

- **FR-016**: The demonstration MUST store and retrieve a wrapped device key through the OS credential store on Fedora, and the key MUST survive an app restart and a reboot.
- **FR-017**: When the credential store is unavailable, the demonstration MUST fail with a clear error and MUST NOT fall back to storing the key in plaintext.

**Findings**

- **FR-018**: Each spike MUST produce a written finding containing: outcome (go / conditional go / no-go), environment (device model, OS version), reproduction steps, evidence, the approach chosen for P1, and the fallback.
- **FR-019**: Any finding that contradicts `docs/design.md` or an ADR MUST name the section or ADR that needs changing.
- **FR-020**: Spike code MUST be kept apart from future P1 code and labelled as throwaway, so it is not mistaken for production code.

### Key Entities

- **Spike Finding**: The record of one spike's result. It holds the outcome, environment, reproduction steps, evidence, chosen approach, fallback, and the design sections affected.
- **Test Media Asset**: A large encrypted test video with a known plaintext marker. It is used to check correct decryption and the absence of plaintext on disk.
- **Transfer Key**: A device-bound key, usable without user authentication, that protects the file keys of uploads still in the queue. It lets an upload continue after the system restarts the app while it is locked.
- **Wrapped Test Key**: A stand-in for the vault Master Key, protected by a device key, used to prove the lock and unlock paths.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All five spikes have a recorded finding with every required field filled in, and at most one finding has no chosen P1 approach.
- **SC-002**: On the Android test device, seeking to any of 10 random positions in a 500 MB encrypted video resumes playback within 2 seconds each time.
- **SC-003**: After playback and seeking, a search of all app-writable storage finds 0 occurrences of the plaintext marker.
- **SC-004**: A 300 MB upload started on Android completes while the app spends at least 10 minutes in the background and locked, and the stored object matches the source exactly.
- **SC-005**: When the device moves from Wi-Fi to mobile data only, 0 bytes of upload traffic go over mobile data after a 30-second grace period.
- **SC-006**: An upload interrupted at 30% or later finishes after resuming, having re-sent at most one part's worth of data.
- **SC-007**: Biometric and PIN unlock both recover the test key correctly in 10 out of 10 attempts each.
- **SC-008**: The desktop credential store returns the correct key after an app restart and after a reboot on Fedora.
- **SC-009**: Every no-go or conditional finding comes with a proposed design change that the Owner can decide on in one review.

## Assumptions

- The Owner has the existing Cloudflare account with R2 enabled. A dedicated spike bucket and a spike gateway are created in it and can be deleted afterwards.
- Test data is synthetic: generated test videos and files, never real personal content.
- Spike quality is throwaway. Each spike is timeboxed to about 1–2 working days. A spike that runs over its timebox is recorded as conditional or no-go with what was learned.
- The plaintext-on-disk check covers the app's own writable storage and system temp locations. Full-device forensic analysis is out of scope.
- Spike 1 is tested on Android and Linux desktop.
- Android test device: a physical phone with a fingerprint sensor, running Android 14 or later. The exact model and OS version are recorded in each finding. If it runs Android 15 or later, the background-transfer daily time budget is observed too.
- Desktop scope is Linux first. Windows (credential store and media playback) is not tested in P0. It is recorded as an open risk to prove at the start of P1 work on Windows.
- Spike order follows risk: 1 → 2 → 3 → 4 → 5. Spike 4's gateway is reused by Spike 2's upload.
