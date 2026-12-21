# helix-ssh-mcp

Helix MCP server: persistent SSH/PTY/SFTP, task runtime, credentials and remote jobs for AI agents.

## Install

```bash
npm install -g helix-ssh-mcp
helix-ssh-mcp install
```

`install` creates the config (Harness defaults), writes `HELIX_AI_GUIDE.md` next to it,
adds a marker-delimited block to the user-level `~/.claude/CLAUDE.md`, and registers
`helix-ssh` with Claude Code (user scope) and Codex when each CLI is on PATH. Missing
clients are reported with their manual `mcp add` command. Restart the client afterwards
and ask it to call `helix_help`; `localGuide` points at the installed guide.

Offline single-file install:

```bash
npm install -g --omit=optional ./helix-ssh-mcp-0.5.1.tgz
```

This tarball carries both Windows and Linux x64 daemons under `platform/`. When
installed from the registry, the daemon binary is also available as a platform-specific
optional dependency:

- `helixd-win32-x64` (Windows x64)
- `helixd-linux-x64-gnu` (Linux x64, glibc >= 2.35; built on Ubuntu 22.04)

If your platform is not covered, install from a GitHub Release and set
`HELIX_CREDENTIAL_BROKER` to the `helixd` path.

## Configuration

The server reads `%APPDATA%\Helix\ssh-mcp.json` on Windows and
`~/.config/helix/ssh-mcp.json` on Linux. Override with `HELIX_SSH_CONFIG`.

## Uninstall

```bash
helix-ssh-mcp uninstall            # stop the daemon and print the remaining steps
claude mcp remove helix-ssh
npm uninstall -g helix-ssh-mcp helixd-win32-x64
```

`uninstall --purge` also deletes the local `ssh-mcp.json`, `HELIX_AI_GUIDE.md`, and the
`helix-ssh` block from `~/.claude/CLAUDE.md` (other content is preserved).
The daemon must be stopped before `npm uninstall`, otherwise Windows keeps
running the deleted binary until it is terminated.

## Notes

0.5.1 includes the `install` command, bundled platform binaries, the operations
guide and CLAUDE.md integration. Publish order for registry updates: platform
packages first (`helixd-win32-x64`, `helixd-linux-x64-gnu`), then `helix-ssh-mcp`.
