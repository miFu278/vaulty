# P0 Findings

One section per spike. Fields follow `data-model.md` → Spike Finding. A finding is **recorded** only when every required field is filled in (SC-001).

## Environment

Tool versions recorded in T002:

- Desktop: Fedora 45 (GNOME), WebKitGTK: _
- Rust: _ (rustup) · Android targets: _
- JDK: _ · Android SDK platform / build-tools / NDK: _
- tauri-cli: _ · Node / pnpm: _ · wrangler: _
- ffmpeg: _
- Phone: model _, Android _

<!-- Copy this block for each spike section below. -->

## S1 — Encrypted video play and seek

- **Outcome**: _not started_ (go / conditional / no-go)
- **Approaches tried**: _
- **Approach for P1**: _
- **Fallback**: _ (required unless go)
- **Environment**: _
- **Repro steps**: _
- **Evidence**: SC-002 (10 seeks, each ≤ 2 s): _ · SC-003 (marker hits): _ · transport per platform: _
- **Design impact**: _ (`docs/design.md` §2, §11 if transport A failed)
- **Timebox used**: _ days

## S2 — Background upload while locked, Wi-Fi only

- **Outcome**: _not started_
- **Approaches tried**: _
- **Approach for P1**: _
- **Fallback**: _
- **Environment**: _
- **Repro steps**: _
- **Evidence**: SC-004 (300 MB, ≥ 10 min backgrounded and locked, hash match): _ · SC-005 (bytes over mobile data after 30 s): _ · Master Key held while locked: _ · survives `am kill`: _ · notification (normal / permission denied): _ · Android 15+ time budget: _
- **Design impact**: _
- **Timebox used**: _ days

## S3 — Biometric and PIN unlock on Android

- **Outcome**: _not started_
- **Approaches tried**: _
- **Approach for P1**: _
- **Fallback**: _
- **Environment**: _
- **Repro steps**: _
- **Evidence**: SC-007 (fingerprint 10/10, PIN 10/10): _ · key needs user auth (not UI-only): _ · non-exportable, in secure hardware: _ · after an enrollment change: _ · wrong-PIN counting: _
- **Design impact**: _
- **Timebox used**: _ days

## S4 — Resumable R2 upload

- **Outcome**: _not started_
- **Approaches tried**: _ (presigned / proxy)
- **Approach for P1**: _
- **Fallback**: _
- **Environment**: _
- **Repro steps**: _
- **Evidence**: SC-006 (parts re-sent on resume): _ · hash match: _ · mid-upload re-sign: _ · abort cleanup: _
- **Design impact**: _
- **Timebox used**: _ days

## S5 — Linux credential store

- **Outcome**: _not started_
- **Approaches tried**: _
- **Approach for P1**: _
- **Fallback**: _
- **Environment**: _
- **Repro steps**: _
- **Evidence**: SC-008 (after app restart / after reboot): _ · no keyring → clear error, no file written: _ · second user cannot read: _
- **Design impact**: _
- **Timebox used**: _ days

## Not tested in P0

- Windows (DPAPI, media playback) — deferred to P1 (spec Assumptions).
- Doze / battery saver, device clock skew, no-biometric devices, non-GNOME desktops (analysis E4).

## Proposed design changes

_Filled in T041. One entry per no-go or conditional finding, each with the exact edit to `docs/design.md`, the ADRs or the constitution._
