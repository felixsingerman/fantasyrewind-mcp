# FantasyRewind MCP

Ask an AI assistant anything about your own fantasy football leagues, on your own FantasyRewind key:
history, standings, matchups, rosters, trades, FAAB, records, drafts, and in season lineups, free agents
and the playoff picture. Read-only.

The hosted server is at `https://api.fantasyrewind.ai/mcp`. More on the site: https://fantasyrewind.ai/mcp

Listed on the official MCP Registry as `ai.fantasyrewind/fantasyrewind`.

## Connect by URL (hosted)

The hosted server speaks Streamable HTTP, so any client that can connect to a URL uses it directly, with
no package to install. Send your key as `Authorization: Bearer YOUR_FANTASYREWIND_KEY`.

You need two things: a key from Settings, AI assistants (https://fantasyrewind.ai/settings?section=assistants)
and a paid plan (Pro, Premium or the Season Pass, see "Plans" below). A key reads only your own leagues.

**Claude Code**

```bash
claude mcp add --transport http fantasyrewind https://api.fantasyrewind.ai/mcp --header "Authorization: Bearer YOUR_FANTASYREWIND_KEY"
```

Run `/mcp` inside Claude Code to check that `fantasyrewind` is connected.

**Cursor** (`.cursor/mcp.json`, or `~/.cursor/mcp.json` to keep the key out of a project)

```json
{
  "mcpServers": {
    "fantasyrewind": {
      "url": "https://api.fantasyrewind.ai/mcp",
      "headers": { "Authorization": "Bearer YOUR_FANTASYREWIND_KEY" }
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`): asks for the key when the server starts, so it is never written in the
file.

```json
{
  "inputs": [{ "type": "promptString", "id": "fantasyrewind-key", "description": "FantasyRewind key", "password": true }],
  "servers": {
    "fantasyrewind": {
      "type": "http",
      "url": "https://api.fantasyrewind.ai/mcp",
      "headers": { "Authorization": "Bearer ${input:fantasyrewind-key}" }
    }
  }
}
```

Any other client that supports remote MCP servers over Streamable HTTP with custom headers works the same
way: URL `https://api.fantasyrewind.ai/mcp`, header `Authorization: Bearer YOUR_FANTASYREWIND_KEY`.

**Claude Desktop**: it starts local commands rather than connecting by URL, so it uses the npm package. See "Claude Desktop and other stdio clients" below.

**ChatGPT and Claude on the web**: coming soon (OAuth). They will use the same URL and need no key and no
package.

## Try it

> Who has the best all-time record in my league?

The assistant lists your leagues, then asks for the standings across every season.

## Tools

The server has 20 read-only tools. Your assistant picks the right one from your question.

History (Pro, Premium and Season Pass):

| Tool | What it gives |
|---|---|
| `list_my_leagues` | The leagues on your account |
| `get_league_overview` | A league at a glance |
| `get_standings` | Standings, including median and all-play records |
| `get_matchups` | Matchups and scores |
| `get_roster` | A team's roster |
| `get_transactions` | Trades, adds and drops, with a trade value summary |
| `get_head_to_head` | The record between two teams |
| `get_records` | League records |
| `get_player` | A player |
| `get_draft` | Draft results |

In season (Premium and the Season Pass):

| Tool | What it gives |
|---|---|
| `get_league_rules` | The league's rules and settings |
| `get_score_stats` | Scoring stats |
| `get_free_agents` | Free agents |
| `lookup_players` | Player lookup |
| `get_league_rosters` | Every team's roster |
| `get_faab_market` | The FAAB market |
| `check_lineup` | A lineup check |
| `get_playoff_picture` | The playoff picture |
| `get_defense_streaming` | Defense streaming options |
| `get_depth_by_usage` | Depth by usage |

## Plans

The hosted server needs a paid plan. Pro, Premium and the Season Pass include the history tools. The
in-season tools need Premium or the Season Pass. Without a plan, a tool call answers with a message that
says so.

## Privacy

Tools return team names, never a manager's real name, nickname or e-mail address. They are read-only: the
assistant can look at your leagues and cannot change anything in them. Nothing leaves your machine except
the messages your assistant sends to FantasyRewind, and the key is sent only in the `Authorization` header
of those requests (over https).

## Claude Desktop and other stdio clients

Claude Desktop starts local commands rather than connecting by URL, so it uses the stdio relay in the npm
package `@fantasyrewind/mcp`. Add this to `claude_desktop_config.json` (Settings, Developer, Edit Config),
put your key in `FANTASYREWIND_API_KEY`, and restart Claude Desktop:

```json
{
  "mcpServers": {
    "fantasyrewind": {
      "command": "npx",
      "args": ["-y", "@fantasyrewind/mcp"],
      "env": { "FANTASYREWIND_API_KEY": "YOUR_FANTASYREWIND_KEY" }
    }
  }
}
```

Any other client that can only launch a command works the same way: command `npx`, arguments
`-y @fantasyrewind/mcp`, environment `FANTASYREWIND_API_KEY`. On Windows, a client that cannot run `npx`
directly uses command `cmd` with arguments `/c npx -y @fantasyrewind/mcp`. It needs Node 20 or later. You
need the same key and paid plan as for the URL setups above.

## How the relay behaves

The relay in this repository is a small stdio program with no dependencies. It does no fantasy logic of
its own: it reads one JSON-RPC message per line on stdin, sends each to the hosted server with your key,
and writes each answer as one line on stdout. New tools and prompts appear on the hosted server and show up
in the relay with no package update.

- Each line on stdin is one JSON-RPC message. A line that is not JSON is answered with a `-32700` error and
  a JSON array (a batch) with `-32600`: the hosted server takes one message per request.
- Up to four requests are in flight at once; answers can arrive out of order, which JSON-RPC allows.
- A request that gets no answer in 60 seconds, or cannot reach the server, is answered with a `-32000`
  error that names the problem. The key is never in it.
- When your input closes, the relay waits for the requests still running, then exits.
- stdout carries only protocol. Everything else goes to stderr, and never the key.
- Without a key the relay still starts and lists no tools; its `initialize` answer tells the assistant to
  set `FANTASYREWIND_API_KEY`.

## Settings

| Variable | What it does |
|---|---|
| `FANTASYREWIND_API_KEY` | Your key. Required for tools to work. |
| `FANTASYREWIND_MCP_URL` | Only to point at a local server or a test stub. Default `https://api.fantasyrewind.ai/mcp`. It must be https, or http on localhost: the key is sent in a header. |

Those are the only variables the relay reads.

## Keep your key safe

- Do not commit an MCP config that contains the key. Put it in a user-level config, or use VS Code's
  prompt as shown above.
- If a key leaks, revoke it and make a new one under Settings, AI assistants.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

## License

MIT
