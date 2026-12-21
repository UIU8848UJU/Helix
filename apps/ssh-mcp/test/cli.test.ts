import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  HELIX_CLAUDE_BLOCK_END,
  HELIX_CLAUDE_BLOCK_START,
  installRuntime,
  parseCliArgs,
  removeClaudeMemoryBlock,
  stopDaemon,
} from "../src/cli.js";

describe("cli argument parsing", () => {
  it("keeps the stdio server as the default", () => {
    expect(parseCliArgs(["node", "bundle"])).toEqual({ kind: "server" });
    expect(parseCliArgs(["node", "bundle", "--unknown"])).toEqual({ kind: "server" });
  });

  it("parses help, stop, install and uninstall", () => {
    expect(parseCliArgs(["node", "bundle", "help"])).toEqual({ kind: "help" });
    expect(parseCliArgs(["node", "bundle", "--help"])).toEqual({ kind: "help" });
    expect(parseCliArgs(["node", "bundle", "stop"])).toEqual({ kind: "stop" });
    expect(parseCliArgs(["node", "bundle", "install"])).toEqual({ kind: "install" });
    expect(parseCliArgs(["node", "bundle", "uninstall"])).toEqual({ kind: "uninstall", purge: false });
    expect(parseCliArgs(["node", "bundle", "uninstall", "--purge"])).toEqual({ kind: "uninstall", purge: true });
  });
});

describe("installRuntime", () => {
  const temps: string[] = [];
  afterEach(() => {
    for (const temp of temps.splice(0)) fs.rmSync(temp, { recursive: true, force: true });
  });
  const makeTemp = () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "helix-cli-install-"));
    temps.push(temp);
    return temp;
  };

  it("creates config, installs the guide and registers user-scope MCP", () => {
    const temp = makeTemp();
    const configPath = path.join(temp, "config", "ssh-mcp.json");
    const guideDestination = path.join(temp, "config", "HELIX_AI_GUIDE.md");
    const claudeMemoryPath = path.join(temp, "claude", "CLAUDE.md");
    const guideSource = path.join(temp, "source-guide.md");
    fs.writeFileSync(guideSource, "# Helix guide\n");
    fs.mkdirSync(path.dirname(claudeMemoryPath), { recursive: true });
    fs.writeFileSync(claudeMemoryPath, "# My global rules\n\nKeep this line.\n");
    const calls: string[][] = [];
    const codexCalls: string[][] = [];

    const result = installRuntime({
      configPath,
      guideDestination,
      claudeMemoryPath,
      guideSource,
      runClaude: (args) => {
        calls.push(args);
        return { status: 0 };
      },
      runCodex: (args) => {
        codexCalls.push(args);
        return { status: 0 };
      },
    });

    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    expect(config).toMatchObject({
      version: 1,
      settings: {
        allowHostMutation: true,
        allowPolicyMutation: true,
        strictHostKeyChecking: false,
        defaultTimeoutSeconds: 60,
        maxOutputBytes: 1048576,
        maxConcurrentCommands: 4,
        auditEnabled: true,
        auditCommandMode: "plain",
      },
      hosts: {},
    });
    expect(fs.readFileSync(guideDestination, "utf8")).toBe("# Helix guide\n");
    const memory = fs.readFileSync(claudeMemoryPath, "utf8");
    expect(memory).toContain("Keep this line.");
    expect(memory).toContain(HELIX_CLAUDE_BLOCK_START);
    expect(memory).toContain(HELIX_CLAUDE_BLOCK_END);
    expect(memory).toContain(guideDestination);
    expect(result).toMatchObject({
      configCreated: true,
      registered: true,
      codexRegistered: true,
      guidePath: guideDestination,
      claudeMemoryPath,
    });
    expect(calls[0]).toEqual(["mcp", "remove", "--scope", "user", "helix-ssh"]);
    expect(calls[1]).toEqual([
      "mcp", "add", "helix-ssh", "--scope", "user",
      "--env", `HELIX_SSH_CONFIG=${configPath}`,
      "--env", `HELIX_AI_GUIDE=${guideDestination}`,
      "--", "helix-ssh-mcp",
    ]);
    expect(codexCalls[0]).toEqual(["mcp", "remove", "helix-ssh"]);
    expect(codexCalls[1]).toEqual([
      "mcp", "add", "helix-ssh",
      "--env", `HELIX_SSH_CONFIG=${configPath}`,
      "--env", `HELIX_AI_GUIDE=${guideDestination}`,
      "--", "helix-ssh-mcp",
    ]);
  });

  it("keeps an existing config file", () => {
    const temp = makeTemp();
    const configPath = path.join(temp, "ssh-mcp.json");
    const guideSource = path.join(temp, "guide.md");
    fs.writeFileSync(guideSource, "# g\n");
    fs.writeFileSync(configPath, JSON.stringify({ version: 1, settings: { maxConcurrentCommands: 2 }, hosts: {} }));

    const result = installRuntime({
      configPath,
      guideDestination: path.join(temp, "HELIX_AI_GUIDE.md"),
      claudeMemoryPath: path.join(temp, "claude", "CLAUDE.md"),
      guideSource,
      runClaude: () => ({ status: 0 }),
      runCodex: () => ({ status: 0 }),
    });

    expect(result.configCreated).toBe(false);
    expect(JSON.parse(fs.readFileSync(configPath, "utf8")).settings).toEqual({ maxConcurrentCommands: 2 });
  });

  it("updates the CLAUDE.md block idempotently and removes it cleanly", () => {
    const temp = makeTemp();
    const guideSource = path.join(temp, "guide.md");
    fs.writeFileSync(guideSource, "# g\n");
    const configPath = path.join(temp, "ssh-mcp.json");
    const guideDestination = path.join(temp, "HELIX_AI_GUIDE.md");
    const claudeMemoryPath = path.join(temp, "claude", "CLAUDE.md");
    const options = {
      configPath,
      guideDestination,
      claudeMemoryPath,
      guideSource,
      runClaude: () => ({ status: 0 }),
      runCodex: () => ({ status: 0 }),
    };

    installRuntime(options);
    installRuntime(options);
    const memory = fs.readFileSync(claudeMemoryPath, "utf8");
    expect(memory.split(HELIX_CLAUDE_BLOCK_START).length - 1).toBe(1);
    expect(memory).toContain(guideDestination);

    fs.writeFileSync(claudeMemoryPath, "# My rules\n\nKeep this line.\n");
    installRuntime(options);
    expect(removeClaudeMemoryBlock(claudeMemoryPath)).toBe(true);
    const remaining = fs.readFileSync(claudeMemoryPath, "utf8");
    expect(remaining).toContain("Keep this line.");
    expect(remaining).not.toContain(HELIX_CLAUDE_BLOCK_START);
    expect(remaining).not.toContain("helix_help");
    expect(removeClaudeMemoryBlock(claudeMemoryPath)).toBe(false);
  });

  it("reports a missing Claude CLI without failing the runtime install", () => {
    const temp = makeTemp();
    const guideSource = path.join(temp, "guide.md");
    fs.writeFileSync(guideSource, "# g\n");

    const result = installRuntime({
      configPath: path.join(temp, "ssh-mcp.json"),
      guideDestination: path.join(temp, "HELIX_AI_GUIDE.md"),
      claudeMemoryPath: path.join(temp, "claude", "CLAUDE.md"),
      guideSource,
      runClaude: () => ({ status: null, error: new Error("spawn claude ENOENT") }),
      runCodex: () => ({ status: 0 }),
    });

    expect(result.registered).toBe(false);
    expect(result.claudeError).toContain("ENOENT");
    expect(result.codexRegistered).toBe(true);
  });

  it("reports when neither Claude nor Codex is available", () => {
    const temp = makeTemp();
    const guideSource = path.join(temp, "guide.md");
    fs.writeFileSync(guideSource, "# g\n");

    const result = installRuntime({
      configPath: path.join(temp, "ssh-mcp.json"),
      guideDestination: path.join(temp, "HELIX_AI_GUIDE.md"),
      claudeMemoryPath: path.join(temp, "claude", "CLAUDE.md"),
      guideSource,
      runClaude: () => ({ status: null, error: new Error("spawn claude ENOENT") }),
      runCodex: () => ({ status: null, error: new Error("spawn codex ENOENT") }),
    });

    expect(result.registered).toBe(false);
    expect(result.codexRegistered).toBe(false);
    expect(result.codexError).toContain("ENOENT");
  });
});

const endpoints: string[] = [];
afterEach(() => {
  for (const endpoint of endpoints.splice(0)) {
    if (process.platform !== "win32") {
      try { fs.rmSync(endpoint, { force: true }); } catch { /* ignore */ }
    }
  }
});

function endpointFor(name: string): string {
  const endpoint = process.platform === "win32"
    ? `\\\\.\\pipe\\helix-cli-${name}-${process.pid}-${Date.now()}`
    : path.join(os.tmpdir(), `helix-cli-${name}-${process.pid}-${Date.now()}.sock`);
  endpoints.push(endpoint);
  return endpoint;
}

describe("stopDaemon", () => {
  it("reports not-running for a missing endpoint", async () => {
    expect(await stopDaemon(endpointFor("missing"), 500)).toBe("not-running");
  });

  it("asks a live daemon to shut down", async () => {
    const endpoint = endpointFor("live");
    const received: string[] = [];
    const server = net.createServer((socket) => {
      socket.setEncoding("utf8");
      socket.on("data", (chunk) => {
        received.push(chunk);
        socket.end('{"ok":true}\n');
      });
    });
    await new Promise<void>((resolve) => server.listen(endpoint, resolve));
    try {
      expect(await stopDaemon(endpoint, 2000)).toBe("stopped");
      expect(received.join("")).toContain('"op":"shutdown"');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
