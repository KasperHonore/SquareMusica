# SquareMusica

One Discord guild only (`docs/ADR-001-guild-scope.md`). Keep `core/` independent of `transports/`, behaviour consistent across Discord, HTTP and Socket.io, and configuration fail-fast. Preserve `.github/workflows/ci.yml` gates.

`.claude/` is private and untracked. Shared scripts and docs must not depend on it. Build from the root with `docker build -t kasperhonore/discord-music .`. Pushing the image requires separate approval.
