# Data Model: P0 Risk Spikes

These are the entities the spikes produce or exercise. Byte layouts are in [contracts/](contracts/).

## Spike Finding

The deliverable, one per spike, written to `findings.md`.

| Field | Type | Rule |
|---|---|---|
| `spike` | enum `S1`…`S5` | required |
| `outcome` | enum `go` \| `conditional` \| `no-go` | required |
| `approach_tried` | list of text | every approach attempted, in order |
| `approach_for_p1` | text | required unless `no-go` with no viable fallback (at most one such spike, per SC-001) |
| `fallback` | text | required when `outcome` ≠ `go` |
| `environment` | device model, OS version, WebView/WebKitGTK version, app build | required |
| `repro_steps` | numbered list | another person must be able to rerun them |
| `evidence` | logs, measurements against the SC numbers, screenshots | each relevant SC gets a measured value |
| `design_impact` | list of `docs/design.md` §, ADR, or constitution section | required when the finding contradicts them (FR-019) |
| `timebox_used` | days | over the timebox → `outcome` cannot be `go` without a note |

State: `not started → running → recorded`. A finding is `recorded` only when every required field is filled in.

## Test Media Asset

| Field | Rule |
|---|---|
| plaintext file | generated: valid MP4 ≥ 500 MB (spike 1) or random bytes ≥ 300 MB (spikes 2 and 4) |
| marker | a random 32-byte value, written in hex into the plaintext: inside the MP4 `comment` metadata for video, repeated at known offsets for random files |
| DEK | random 32 bytes, kept only in the spike's test key file or wrapped by a test key |
| ciphertext | per [chunk-format.md](contracts/chunk-format.md) |
| plaintext SHA-256 | recorded, so byte-identity checks have something to compare against |

The marker is how SC-003 is checked: after the run, scan app storage and temp directories for it.

## Encrypted File (seekable)

See [contracts/chunk-format.md](contracts/chunk-format.md). In short: a header (magic, version, chunk size), then N sealed chunks. Chunk *i* covers plaintext bytes `[i·C, min((i+1)·C, len))` with C = 4 MiB. The last chunk sets the last flag, and an empty file still has one final empty chunk.

Derived rule: plaintext offset `p` maps to chunk `⌊p/C⌋` at ciphertext offset `H + ⌊p/C⌋·(C+16)`, where H is the header length and 16 is the Poly1305 tag.

## Upload Session (spike 4, reused by spike 2)

Persisted locally so an upload can resume after an interruption or a process restart.

| Field | Rule |
|---|---|
| `object_key` | random UUID |
| `upload_id` | from Worker `create` |
| `part_size` | 8 MiB; every part except the last is exactly this size |
| `total_size` | ciphertext length |
| `parts` | list of `{part_number (1-based), etag}` for parts R2 accepted |
| `state` | `created → uploading ⇄ paused → completing → completed`, or `→ aborted` |

Rules:

- Resume uploads only the parts missing from `parts`.
- `completing` sends all `parts` sorted by number.
- A failed complete stays in `completing` and is retried. It never re-uploads.
- `paused` is entered when the network is metered or the connection is lost (spike 2).

## Wrapped Test Key (spike 3, spike 5)

| Field | Rule |
|---|---|
| `test_master_key` | random 32 bytes, a stand-in for the Master Key |
| `wrap_biometric` | `test_master_key` sealed by a Keystore AES-GCM key that requires BIOMETRIC_STRONG and is invalidated on enrollment change (Android) |
| `wrap_pin` | `test_master_key` sealed by a KEK = Argon2id(PIN, salt, params recorded) |
| `wrap_desktop` | `test_master_key` sealed by a random device key that is stored in Secret Service (Linux) |
| `failed_pin_attempts` | counter on the device; the wipe threshold is out of P0 scope, only counting is checked |

## Transfer Key and queued DEK (spike 2; research R7)

| Field | Rule |
|---|---|
| Transfer Key | Keystore key, non-exportable, **no** user-auth requirement |
| queued entry | `{upload session, DEK sealed by Transfer Key, source file URI}` |

Rules:

- A queued entry's DEK is removed when its upload reaches `completed` or `aborted`.
- The Master Key is never needed to run a queued upload.
- In a process the system restarted, there is no Tauri runtime. The JobService (Kotlin) unseals the DEKs with the Transfer Key and passes them to Rust over JNI.
