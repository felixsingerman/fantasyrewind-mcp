import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The README's config blocks are what users paste: they must parse, name the right command, and carry
// placeholders, never a key.

const readme = readFileSync(fileURLToPath(new URL("../../README.md", import.meta.url)), "utf8");
const blocks = (lang: string): string[] => [...readme.matchAll(new RegExp("```" + lang + "\\n([\\s\\S]*?)```", "g"))].map((m) => m[1]);

describe("README config blocks", () => {
  const configs = blocks("json").map((b) => JSON.parse(b) as Record<string, any>);

  it("every json block parses", () => {
    expect(configs).toHaveLength(3);
  });

  it("the Claude Desktop block launches npx -y @fantasyrewind/mcp with the key in env", () => {
    const desktop = configs.find((c) => c.mcpServers?.fantasyrewind?.command === "npx");
    expect(desktop?.mcpServers.fantasyrewind).toEqual({
      command: "npx",
      args: ["-y", "@fantasyrewind/mcp"],
      env: { FANTASYREWIND_API_KEY: "YOUR_FANTASYREWIND_KEY" },
    });
  });

  it("the VS Code block asks for the key as a password and passes it through env", () => {
    const vscode = configs.find((c) => c.servers?.fantasyrewind?.command === "npx");
    expect(vscode?.inputs).toEqual([expect.objectContaining({ type: "promptString", password: true })]);
    const id = vscode?.inputs[0].id;
    expect(vscode?.servers.fantasyrewind).toEqual({
      command: "npx",
      args: ["-y", "@fantasyrewind/mcp"],
      env: { FANTASYREWIND_API_KEY: `\${input:${id}}` },
    });
  });

  it("the by-URL Cursor block points at the hosted server", () => {
    const url = configs.find((c) => c.mcpServers?.fantasyrewind?.url);
    expect(url?.mcpServers.fantasyrewind).toEqual({
      url: "https://api.fantasyrewind.ai/mcp",
      headers: { Authorization: "Bearer YOUR_FANTASYREWIND_KEY" },
    });
  });

  it("the Claude Code commands name the package and the key variable", () => {
    const bash = blocks("bash").join("\n");
    expect(bash).toContain("claude mcp add fantasyrewind -e FANTASYREWIND_API_KEY=YOUR_FANTASYREWIND_KEY -- npx -y @fantasyrewind/mcp");
    expect(bash).toContain("claude mcp add --transport http fantasyrewind https://api.fantasyrewind.ai/mcp");
  });
});

describe("README text", () => {
  it("shows only placeholder keys", () => {
    expect(readme).not.toMatch(/frk_[A-Za-z0-9]{6,}/);
    expect(readme).toContain("YOUR_FANTASYREWIND_KEY");
  });

  it("states the privacy line, read-only, paid plans and where to get a key", () => {
    expect(readme).toMatch(/team names/i);
    expect(readme).toMatch(/read-only/i);
    expect(readme).toMatch(/paid plan/i);
    expect(readme).toContain("https://fantasyrewind.ai/settings?section=assistants");
    expect(readme).toContain("https://api.fantasyrewind.ai/mcp");
  });

  it("names Claude Desktop, Claude Code, Cursor and VS Code", () => {
    for (const client of ["Claude Desktop", "Claude Code", "Cursor", "VS Code"]) expect(readme, client).toContain(client);
  });

  it("names no price", () => {
    expect(readme).not.toMatch(/\$\d/);
  });
});
