import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { GlobalSettings } from "./types.js";

export function expandHome(input: string): string {
  if (input === "~") return os.homedir();
  if (input.startsWith("~/") || input.startsWith("~\\")) {
    return path.join(os.homedir(), input.slice(2));
  }
  return input;
}

export function getConfigPath(): string {
  if (process.env.HELIX_SSH_CONFIG) {
    return path.resolve(expandHome(process.env.HELIX_SSH_CONFIG));
  }
  if (process.platform === "win32") {
    const base = process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming");
    return path.join(base, "Helix", "ssh-mcp.json");
  }
  const base = process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config");
  return path.join(base, "helix", "ssh-mcp.json");
}

export function getAuditPath(): string {
  if (process.env.HELIX_SSH_AUDIT_LOG) {
    return path.resolve(expandHome(process.env.HELIX_SSH_AUDIT_LOG));
  }
  if (process.platform === "win32") {
    const base = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "Helix", "ssh-mcp", "audit.jsonl");
  }
  const base = process.env.XDG_STATE_HOME ?? path.join(os.homedir(), ".local", "state");
  return path.join(base, "helix", "ssh-mcp", "audit.jsonl");
}

// Optional per-platform npm packages ship the daemon binary; resolve one when
// the package is installed from the registry.
const requireFromBundle = createRequire(import.meta.url);

function bundledBrokerPath(): string | null {
  const packages = process.platform === "win32"
    ? ["helixd-win32-x64"]
    : process.arch === "arm64"
      ? ["helixd-linux-arm64-gnu"]
      : ["helixd-linux-x64-gnu"];
  for (const name of packages) {
    try {
      const resolved = requireFromBundle(name) as string;
      if (resolved) return resolved;
    } catch {
      // optional dependency not installed for this platform
    }
  }
  // Self-contained tarballs carry both platform daemons under platform/ so a
  // single `npm install -g ./helix-ssh-mcp-*.tgz` works without registry access.
  const here = path.dirname(fileURLToPath(import.meta.url));
  const platformKey = process.platform === "win32"
    ? "win32-x64"
    : process.arch === "arm64"
      ? "linux-arm64"
      : "linux-x64";
  const executable = process.platform === "win32" ? "helixd.exe" : "helixd";
  const packaged = path.resolve(here, "..", "platform", platformKey, executable);
  if (!fs.existsSync(packaged)) return null;
  if (process.platform !== "win32") {
    try {
      fs.accessSync(packaged, fs.constants.X_OK);
    } catch {
      try { fs.chmodSync(packaged, 0o755); } catch { /* read-only install tree */ }
    }
  }
  return packaged;
}

export function getCredentialBrokerPath(settings?: GlobalSettings): string {
  const configured = process.env.HELIX_CREDENTIAL_BROKER ?? settings?.credentialBrokerPath ?? undefined;
  if (configured) return path.resolve(expandHome(configured));
  const bundled = bundledBrokerPath();
  if (bundled) return bundled;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const executable = process.platform === "win32"
    ? "helixd.exe"
    : "helixd";
  return path.resolve(here, "../../../target/release", executable);
}

export function getLocalPathRoots(): string[] {
  const raw = process.env.HELIX_LOCAL_PATH_ROOTS;
  if (raw) {
    const delimiter = process.platform === "win32" ? ";" : ":";
    return raw
      .split(delimiter)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => path.resolve(expandHome(item)));
  }

  if (process.platform !== "win32") return [path.parse(process.cwd()).root];

  const roots = [process.cwd(), os.homedir(), os.tmpdir()]
    .map((item) => path.parse(path.resolve(item)).root)
    .filter(Boolean);
  return [...new Set(roots)];
}
