# Spikes — THROWAWAY

Everything under `spikes/` is **throwaway P0 spike code, not carried into P1** (spec FR-020).

- Findings: [../specs/001-p0-risk-spikes/findings.md](../specs/001-p0-risk-spikes/findings.md)
- How to run: [../specs/001-p0-risk-spikes/quickstart.md](../specs/001-p0-risk-spikes/quickstart.md)

Planned folders, one per spike area:

- `stream-format/` — Rust lib: STREAM encrypt/decrypt, range→chunk mapping (spike 1).
- `assetgen/` — Rust CLI: test video/file with plaintext marker, encrypted.
- `r2-upload/` — Rust lib + CLI: resumable multipart via Worker presign (spike 4).
- `keystore-desktop/` — Rust CLI: wrapped key via Secret Service (spike 5).
- `app/` — Tauri v2 app (Linux + Android), one screen per device spike (spikes 1–3).
- `worker/` — Cloudflare Worker (TS): multipart presign/complete/abort.
