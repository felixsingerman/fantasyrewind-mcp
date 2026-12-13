import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The README's config blocks are what users paste: they must parse, name the right URL or command, and
// carry placeholders, never a key. The hosted URL setup comes first; the npm relay (published as
// @fantasyrewind/mcp) is the Claude Desktop and stdio section after it.

const readme = readFileSync(fileURLToPath(new URL("../../README.md", import.meta.url)), "utf8");
const blocks = (lang: string): string[] => [...readme.matchAll(new RegExp("```" + lang + "\\n([\\s\\S]*?)```", "g"))].map((m) => m[1]);

const HISTORY_TOOLS = [
  "list_my_leagues",
  "get_league_overview",
  "get_standings",
  "get_matchups",
  "get_roster",
  "get_transactions",
  "get_head_to_head",
  "get_records",
  "get_player",
  "get_draft",
];
const IN_SEASON_TOOLS = [
  "get_league_rules",
  "get_score_stats",
  "get_free_agents",
  "lookup_players",
  "get_league_rosters",
  "get_faab_market",
  "check_lineup",
  "get_playoff_picture",
  "get_defense_streaming",
  "get_depth_by_usage",
];

describe("README config blocks", () => {
  const configs = blocks("json").map((b) => JSON.parse(b) as Record<string, any>);

  it("every json block parses", () => {
    expect(configs).toHaveLength(3);
  });

  it("the Cursor block points at the hosted server with a Bearer header", () => {
    const cursor = configs.find((c) => c.mcpServers?.fantasyrewind?.url);
    expect(cursor?.mcpServers.fantasyrewind).toEqual({
      url: "https://api.fantasyrewind.ai/mcp",
      headers: { Authorization: "Bearer YOUR_FANTASYREWIND_KEY" },
    });
  });

  it("the VS Code block is an http server that asks for the key as a password", () => {
    const vscode = configs.find((c) => c.servers?.fantasyrewind);
    expect(vscode?.inputs).toEqual([expect.objectContaining({ type: "promptString", password: true })]);
    const id = vscode?.inputs[0].id;
    expect(vscode?.servers.fantasyrewind).toEqual({
      type: "http",
      url: "https://api.fantasyrewind.ai/mcp",
      headers: { Authorization: `Bearer \${input:${id}}` },
    });
  });

  it("the Claude Desktop block launches npx -y @fantasyrewind/mcp with the key in env", () => {
    const desktop = configs.find((c) => c.mcpServers?.fantasyrewind?.command === "npx");
    expect(desktop?.mcpServers.fantasyrewind).toEqual({
      command: "npx",
      args: ["-y", "@fantasyrewind/mcp"],
      env: { FANTASYREWIND_API_KEY: "YOUR_FANTASYREWIND_KEY" },
    });
  });

  it("the only claude mcp add command is the by-URL one with a Bearer header", () => {
    const adds = blocks("bash").flatMap((b) => b.split("\n")).filter((line) => line.includes("claude mcp add"));
    expect(adds).toEqual([
      'claude mcp add --transport http fantasyrewind https://api.fantasyrewind.ai/mcp --header "Authorization: Bearer YOUR_FANTASYREWIND_KEY"',
    ]);
  });
});

describe("README structure", () => {
  const headings = [...readme.matchAll(/^## (.+)$/gm)].map((m) => m[1]);

  it("the first setup section is Connect by URL (hosted)", () => {
    expect(headings[0]).toBe("Connect by URL (hosted)");
  });

  it("the Claude Desktop section comes after it and shows the npx command and the env var", () => {
    const desktop = headings.findIndex((h) => /Claude Desktop/.test(h));
    expect(desktop).toBeGreaterThan(0);
    expect(headings[desktop]).not.toMatch(/coming soon/i);
    const start = readme.indexOf(`## ${headings[desktop]}`);
    const next = headings[desktop + 1];
    const section = readme.slice(start, next ? readme.indexOf(`## ${next}`) : undefined);
    expect(section).toContain("npx -y @fantasyrewind/mcp");
    expect(section).toContain("FANTASYREWIND_API_KEY");
    expect(section).not.toMatch(/not published|not available yet|does not work today|coming soon/i);
    expect(section).not.toMatch(/frk_[A-Za-z0-9]{6,}/);
    expect(section).toContain("YOUR_FANTASYREWIND_KEY");
  });

  it("the whole README no longer says the package is unpublished", () => {
    expect(readme).not.toMatch(/not published yet|does not work today|once the package is out/i);
  });

  it("the by-URL section does not duplicate the npx setup and points to the Claude Desktop section", () => {
    const urlSection = readme.slice(readme.indexOf("## Connect by URL (hosted)"), readme.indexOf("## Try it"));
    expect(urlSection).not.toContain("npx");
    expect(urlSection).toContain("Claude Desktop and other stdio clients");
  });

  // Felix confirmed Claude on the web end to end on 14 Dec 2026; ChatGPT is untested, so it stays "coming next".
  it("puts Claude on the web first in the by-URL section: a FantasyRewind sign-in, no key, the URL, and the four steps", () => {
    const urlSection = readme.slice(readme.indexOf("## Connect by URL (hosted)"), readme.indexOf("## Try it"));
    const web = urlSection.indexOf("**Claude on the web** (a FantasyRewind sign-in, no key)");
    expect(web).toBeGreaterThan(-1);
    expect(web).toBeLessThan(urlSection.indexOf("**Claude Code**"));
    const steps = urlSection.slice(web, urlSection.indexOf("**Claude Code**"));
    expect(steps).toContain("Settings, then Connectors, and choose Add custom connector");
    expect(steps).toContain("`https://api.fantasyrewind.ai/mcp`");
    expect(steps).toContain("Choose Connect");
    expect(steps).toContain("fantasyrewind.ai");
    expect(steps).not.toMatch(/Bearer|YOUR_FANTASYREWIND_KEY/);
  });

  it("says ChatGPT is coming next, and never says Claude on the web is coming", () => {
    expect(readme).toContain("**ChatGPT**: coming next.");
    expect(readme).not.toMatch(/ChatGPT and Claude on the web/);
    expect(readme).not.toMatch(/Claude on the web[^.\n]*(coming|not yet|next)/i);
    // ChatGPT is named only as "coming next"
    for (const line of readme.split("\n").filter((l) => /ChatGPT/.test(l))) expect(line).toMatch(/coming next/);
  });
});

describe("README text", () => {
  it("shows only placeholder keys", () => {
    expect(readme).not.toMatch(/frk_[A-Za-z0-9]{6,}/);
    expect(readme).toContain("YOUR_FANTASYREWIND_KEY");
  });

  it("every Bearer value is a placeholder or a VS Code input prompt", () => {
    const bearers = [...readme.matchAll(/Bearer ([A-Za-z0-9_${}:-]+)/g)].map((m) => m[1]);
    expect(bearers.length).toBeGreaterThan(0);
    for (const value of bearers) expect(value).toMatch(/^(YOUR_FANTASYREWIND_KEY|\$\{input:[a-z-]+\})$/);
  });

  it("names the hosted URL only as the https api host", () => {
    const urls = new Set([...readme.matchAll(/https:\/\/api\.fantasyrewind\.ai[^\s`"'),]*/g)].map((m) => m[0].replace(/\.$/, "")));
    expect([...urls]).toEqual(["https://api.fantasyrewind.ai/mcp"]);
  });

  it("states the privacy line, read-only, paid plans and where to get a key", () => {
    expect(readme).toMatch(/team names, never a manager's real name, nickname or e-mail address/i);
    expect(readme).toMatch(/read-only/i);
    expect(readme).toMatch(/paid plan/i);
    expect(readme).toContain("https://fantasyrewind.ai/settings?section=assistants");
  });

  it("names the plans that unlock history and in-season tools", () => {
    expect(readme).toMatch(/Pro, Premium and the Season Pass include the history tools/);
    expect(readme).toMatch(/in-season tools need Premium or the Season Pass/);
  });

  it("lists exactly the 20 tools, history then in season", () => {
    const named = [...readme.matchAll(/`((?:get|list|lookup|check)_[a-z_]+)`/g)].map((m) => m[1]);
    expect(named).toEqual([...HISTORY_TOOLS, ...IN_SEASON_TOOLS]);
    expect(new Set(named).size).toBe(20);
    expect(readme).toMatch(/20 read-only tools/);
  });

  it("links the website and names the official MCP Registry entry", () => {
    expect(readme).toContain("https://fantasyrewind.ai/mcp");
    expect(readme).toMatch(/Listed on the official MCP Registry as `ai\.fantasyrewind\/fantasyrewind`/);
  });

  it("names Claude Desktop, Claude Code, Cursor and VS Code", () => {
    for (const client of ["Claude Desktop", "Claude Code", "Cursor", "VS Code"]) expect(readme, client).toContain(client);
  });

  it("names no price", () => {
    expect(readme).not.toMatch(/\$\d/);
  });

  it("says in the intro that it works for any Yahoo, ESPN or Sleeper league, with ESPN's eight seasons and no 'full history'", () => {
    const intro = readme.slice(0, readme.indexOf("## Connect by URL (hosted)"));
    expect(intro).toMatch(/any Yahoo, ESPN or Sleeper league/);
    expect(intro).toMatch(/Yahoo and Sleeper bring every season linked to the league, ESPN up to the last eight/);
    expect(readme).not.toMatch(/full history|whole history/i);
  });

  it("labels the history section \"Every season you import\", not a bare \"Every season\" (ESPN brings up to eight)", () => {
    expect(readme).toContain("**Every season you import.**");
    expect(readme).not.toMatch(/\*\*Every season\.\*\*/);
  });

  it("puts the plan of each in-season tool in its table row: Pro for rules, score stats and the playoff picture, Premium for the rest", () => {
    const PRO_ONLY = ["get_league_rules", "get_score_stats", "get_playoff_picture"];
    const section = readme.slice(readme.indexOf("In season:"), readme.indexOf("## Plans"));
    for (const tool of IN_SEASON_TOOLS) {
      const row = section.split("\n").find((line) => line.startsWith(`| \`${tool}\``));
      expect(row, tool).toBeDefined();
      expect(row, tool).toMatch(PRO_ONLY.includes(tool) ? /\| Pro \|/ : /\| Premium \|/);
    }
    expect(readme).toMatch(/Pro\s+also covers the league rules, score stats and playoff picture/);
  });
});
