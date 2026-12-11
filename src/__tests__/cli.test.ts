import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { idOf, json, KEY, rpcOk, startStub, type Stub } from "./helpers.js";

// The built package, as a client launches it: `node dist/cli.js` over stdio. Builds first, so what
// runs is never stale.

const pkgDir = fileURLToPath(new URL("../../", import.meta.url));
// Built into node_modules/.cache, so the test never touches dist (which npm publishes).
const outDir = "node_modules/.cache/fantasyrewind-mcp-test";
const cli = fileURLToPath(new URL(`../../${outDir}/cli.js`, import.meta.url));
const version = JSON.parse(readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8")).version as string;
const PATH = process.env.PATH ?? "";

beforeAll(() => {
  execFileSync("npx", ["--no-install", "tsup", "--out-dir", outDir], { cwd: pkgDir, stdio: "pipe" });
});

interface Run {
  stdout: string;
  stderr: string;
  code: number | null;
}

/** Runs the CLI with exactly this environment (nothing inherited, so no real key leaks in), feeds stdin, and waits for exit. */
function run(args: string[], env: Record<string, string>, stdin?: string[]): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], { env: { PATH, ...env }, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (c: Buffer) => (stdout += c.toString()));
    child.stderr.on("data", (c: Buffer) => (stderr += c.toString()));
    child.on("error", reject);
    child.on("close", (code) => resolve({ stdout, stderr, code }));
    for (const line of stdin ?? []) child.stdin.write(`${line}\n`);
    child.stdin.end();
  });
}

const msg = (id: number, method: string, params?: unknown) => JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });
const lines = (text: string) => text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, any>);

describe("--version and --help", () => {
  it("--version prints the package.json version and nothing else", async () => {
    const r = await run(["--version"], {});

    expect(r.stdout).toBe(`${version}\n`);
    expect(r.code).toBe(0);
  });

  it("-v is the same", async () => {
    expect((await run(["-v"], {})).stdout).toBe(`${version}\n`);
  });

  it("--help names the package, the key variable and where to get a key", async () => {
    const r = await run(["--help"], {});

    expect(r.stdout).toContain("FANTASYREWIND_API_KEY");
    expect(r.stdout).toContain("npx    args: -y @fantasyrewind/mcp");
    expect(r.stdout).toContain("https://fantasyrewind.ai/settings?section=assistants");
    expect(r.code).toBe(0);
  });
});

describe("start-up checks", () => {
  it("exits 1 before reading anything when FANTASYREWIND_MCP_URL is plain http to another host, and does not print the key", async () => {
    const r = await run([], { FANTASYREWIND_API_KEY: KEY, FANTASYREWIND_MCP_URL: "http://example.com/mcp" });

    expect(r.code).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain("FANTASYREWIND_MCP_URL must be https");
    expect(r.stderr).not.toContain(KEY);
  });

  it("exits 1 when FANTASYREWIND_MCP_URL is not a URL", async () => {
    const r = await run([], { FANTASYREWIND_MCP_URL: "nope" });

    expect(r.code).toBe(1);
    expect(r.stderr).toContain("not a URL");
  });
});

describe("with no key", () => {
  it("answers locally, says so on stderr, and exits 0 when stdin closes", async () => {
    const r = await run([], {}, [msg(1, "initialize", { protocolVersion: "2025-11-25" }), msg(2, "tools/list"), msg(3, "tools/call", { name: "get_standings" })]);

    const out = lines(r.stdout);
    expect(out[0].result.serverInfo).toMatchObject({ name: "fantasyrewind", version });
    expect(out[0].result.instructions).toContain("Set FANTASYREWIND_API_KEY");
    expect(out[1].result).toEqual({ tools: [] });
    expect(out[2].error.code).toBe(-32001);
    expect(r.stderr).toContain("FANTASYREWIND_API_KEY is not set");
    expect(r.code).toBe(0);
  });
});

describe("with a key, against a local stub", () => {
  let stub: Stub;

  beforeAll(async () => {
    stub = await startStub((r, res) => {
      const body = JSON.parse(r.body) as { id?: number; method: string };
      if (body.id === undefined) {
        res.writeHead(202);
        return void res.end();
      }
      if (body.method === "initialize") return json(res, 200, rpcOk(body.id, { protocolVersion: "2025-11-25", echoedAuth: r.headers.authorization }));
      return json(res, 200, rpcOk(idOf(r), { tools: [] }));
    });
  });
  afterAll(() => stub.close());

  it("relays over real stdio, and the key is in no output (even when the server echoes it)", async () => {
    const r = await run([], { FANTASYREWIND_API_KEY: KEY, FANTASYREWIND_MCP_URL: stub.url }, [
      msg(1, "initialize", { protocolVersion: "2025-11-25" }),
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      msg(2, "tools/list"),
    ]);

    const out = lines(r.stdout).sort((a, b) => a.id - b.id);
    expect(out.map((m) => m.id)).toEqual([1, 2]);
    expect(out[1].result).toEqual({ tools: [] });
    expect(stub.seen.every((s) => s.headers.authorization === `Bearer ${KEY}`)).toBe(true);
    expect(stub.seen).toHaveLength(3);
    expect(r.stdout).not.toContain(KEY);
    expect(r.stderr).not.toContain(KEY);
    expect(r.stderr).toContain("ready on stdio");
    expect(r.code).toBe(0);
  });

  it("warns, without printing the key, when the key does not look like a FantasyRewind key", async () => {
    const odd = "not_a_frk_secret_value_123";
    const r = await run([], { FANTASYREWIND_API_KEY: odd, FANTASYREWIND_MCP_URL: stub.url }, []);

    expect(r.stderr).toContain("does not look like a FantasyRewind key");
    expect(r.stderr).not.toContain(odd);
    expect(r.code).toBe(0);
  });

  it("a refused connection is a -32000 error on stdout and the key is nowhere", async () => {
    const dead = await startStub((_r, res) => void res.end());
    const url = dead.url;
    await dead.close();

    const r = await run([], { FANTASYREWIND_API_KEY: KEY, FANTASYREWIND_MCP_URL: url }, [msg(1, "ping")]);

    expect(lines(r.stdout)[0]).toMatchObject({ id: 1, error: { code: -32000 } });
    expect(r.stdout + r.stderr).not.toContain(KEY);
  });
});
