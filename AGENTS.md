# vaulty

Instructions for every agent working in this repository: the Lead and its Pi workers.

## Commands

- Install: `pnpm -C spikes install`
- Test: `cargo test --manifest-path spikes/Cargo.toml && pnpm -C spikes/worker test`
- Lint: `cargo clippy --manifest-path spikes/Cargo.toml --all-targets -- -D warnings`
- Typecheck: `pnpm -C spikes/worker typecheck && pnpm -C spikes/app typecheck`

These cover the P0 spike workspace (`spikes/`, throwaway). Replace them when P1 code lands in `crates/`, `apps/` and `worker/`.

## Layout

- `docs/design.md`: the settled design; `docs/adr/`: decisions with lasting trade-offs.
- `GLOSSARY.md`: domain terms; use them in code and briefs.
- Planned (not created yet): `crates/vault-core`, `crates/downloader`, `apps/tauri`, `worker/` (see design §17).

## Rules

- Keep changes inside the task's write scope.
- Implementation goes through room-dispatch to Pi workers; do not run /speckit-implement.
- Run the test and lint commands above before reporting done.
