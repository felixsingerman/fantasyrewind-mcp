import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkBaseUrl, DEFAULT_MCP_URL, readConfig } from "../config.js";

describe("readConfig", () => {
  it("reads FANTASYREWIND_API_KEY and FANTASYREWIND_MCP_URL, trimmed", () => {
    expect(readConfig({ FANTASYREWIND_API_KEY: "  frk_abc\n", FANTASYREWIND_MCP_URL: " http://localhost:8000/mcp " })).toEqual({
      apiKey: "frk_abc",
      url: "http://localhost:8000/mcp",
    });
  });

  it("defaults to the hosted server and treats blank values as unset", () => {
    expect(DEFAULT_MCP_URL).toBe("https://api.fantasyrewind.ai/mcp");
    expect(readConfig({ FANTASYREWIND_API_KEY: "  ", FANTASYREWIND_MCP_URL: "" })).toEqual({ apiKey: undefined, url: DEFAULT_MCP_URL });
    expect(readConfig({})).toEqual({ apiKey: undefined, url: DEFAULT_MCP_URL });
  });

  it("never takes a key from any other variable", () => {
    const decoys = Object.fromEntries(["API_KEY", "ADMIN_API_KEY", "SECRET_KEY", "ANTHROPIC_API_KEY", "FANTASYREWIND_KEY", "FANTASYREWIND_TOKEN"].map((n) => [n, `frk_decoy_${n}`]));

    expect(readConfig(decoys).apiKey).toBeUndefined();
  });

  it("reads the real process environment by default", () => {
    const before = process.env.FANTASYREWIND_API_KEY;
    process.env.FANTASYREWIND_API_KEY = "frk_from_process";
    try {
      expect(readConfig().apiKey).toBe("frk_from_process");
    } finally {
      if (before === undefined) delete process.env.FANTASYREWIND_API_KEY;
      else process.env.FANTASYREWIND_API_KEY = before;
    }
  });
});

describe("checkBaseUrl", () => {
  it.each([
    ["https://api.fantasyrewind.ai/mcp", true],
    ["https://example.com/mcp", true],
    ["http://localhost:8000/mcp", true],
    ["http://127.0.0.1:8000/mcp", true],
    ["http://[::1]:8000/mcp", true],
    ["https://localhost/mcp", true],
    ["http://api.fantasyrewind.ai/mcp", false],
    ["http://example.com/mcp", false],
    ["http://localhost.evil.com/mcp", false],
    ["http://127.0.0.1.evil.com/mcp", false],
    ["ftp://localhost/mcp", false],
    ["file:///etc/passwd", false],
    ["javascript:alert(1)", false],
    ["not a url", false],
    ["", false],
  ])("%s -> %s", (url, ok) => {
    if (ok) expect(checkBaseUrl(url)).toBe(url);
    else expect(() => checkBaseUrl(url)).toThrow(/FANTASYREWIND_MCP_URL/);
  });
});

describe("the sources", () => {
  const dir = fileURLToPath(new URL("..", import.meta.url));
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  const sources = Object.fromEntries(files.map((f) => [f, readFileSync(`${dir}/${f}`, "utf8")]));

  it("read the environment only in config.ts", () => {
    expect(files).toContain("config.ts");
    for (const [name, text] of Object.entries(sources)) {
      if (name !== "config.ts") expect(text, name).not.toMatch(/process\.env|\benv\./);
    }
  });

  it("name no environment variable except the two", () => {
    const allowed = new Set(["FANTASYREWIND_API_KEY", "FANTASYREWIND_MCP_URL"]);
    const read = new Set([...sources["config.ts"].matchAll(/\benv\.([A-Za-z0-9_]+)/g)].map((m) => m[1]));
    expect(read).toEqual(allowed);
    // Any SCREAMING_SNAKE name with two or more parts, in any source: only the two allowed ones.
    for (const [name, text] of Object.entries(sources)) {
      const names = new Set(text.match(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g) ?? []);
      for (const n of names) {
        if (n.startsWith("FANTASYREWIND_")) expect(allowed.has(n), `${name}: ${n}`).toBe(true);
      }
    }
  });
});
