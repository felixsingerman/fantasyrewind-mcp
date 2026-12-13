# FantasyRewind MCP

Ask Claude, Cursor, VS Code or any MCP client anything about your fantasy football league, and get answers
from the league's own data.

**Works with any Yahoo, ESPN or Sleeper league.** FantasyRewind imports your league and keeps every season
it brings in: Yahoo and Sleeper bring every season linked to the league, ESPN up to the last eight. One key
reads every league on your account.

**Every season you import.** Standings for each season and all time (with median and all-play records), every
matchup and lineup, every add, drop, trade and winning FAAB bid, every draft pick and what it scored,
head-to-head between any two teams, and the record book.

**This season.** Free agents and when waivers clear, every team's needs and FAAB left, how your league
actually bids, lineup problems such as a player stuck in an IR slot, playoff odds and magic numbers,
defense streaming for the playoff weeks, and who backs up whom by recent usage.

For example:

- Who has the best all-time record in our league, counting every season?
- What's my record against my biggest rival, and what was our closest game?
- Who has come out ahead on trades over the years?
- Which teams need a running back, and how much FAAB does each have left?
- Is my lineup legal this week?

Read-only, team names only. Hosted at `https://api.fantasyrewind.ai/mcp`; Claude on the web connects to it by
URL with a FantasyRewind sign-in, and Claude Desktop and other stdio clients use this package. Setup, plans and
more examples: https://fantasyrewind.ai/mcp

Listed on the official MCP Registry as `ai.fantasyrewind/fantasyrewind`.

## Connect by URL (hosted)

The hosted server speaks Streamable HTTP, so any client that can connect to a URL uses it directly, with
no package to install. Claude on the web signs you in to FantasyRewind and needs no key. The other clients
below send your key as `Authorization: Bearer YOUR_FANTASYREWIND_KEY`.

Either way you need a paid plan (Pro, Premium or the Season Pass, see "Plans" below). A connection reads only
your own leagues.

**Claude on the web** (a FantasyRewind sign-in, no key)

1. In Claude (claude.ai), open Settings, then Connectors, and choose Add custom connector.
2. Enter the URL `https://api.fantasyrewind.ai/mcp`.
3. Choose Connect. Claude sends you to fantasyrewind.ai.
4. Sign in to FantasyRewind if asked, then choose Allow.

You can disconnect it at any time under Settings, AI assistants (https://fantasyrewind.ai/settings?section=assistants).

For the clients below you also need a key from that same page. A key reads only your own leagues.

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

**ChatGPT**: coming next.

## Try it

> List my leagues, then tell me who has the best all-time record in each.

The assistant lists your leagues, then reads the all-time standings of each. From there, ask what you want
to know. A few that work:

**From your league's history** (Pro, Premium and the Season Pass)

- Who won each title, and who finished second?
- What's the highest score in our league's history, and who put it up?
- Who drafted Josh Allen in our league, in what round, and what did he score for that team?
- How would last season's standings look if every week also counted a game against the league median?
- Who spent the most FAAB last season, and on which players?
- Who did I start in week 9 last year, and what did my bench score?
- Which season was our highest-scoring, and how often has anyone scored 100 or more?

**This season** (football leagues, during the season)

- What are my playoff odds, and what's my magic number?
- When is our trade deadline, and how do our waivers work?
- Which running backs on waivers have the best rest-of-season rank, and when do waivers clear?
- What do winning bids on running backs usually look like in our league mid-season?
- Which free-agent defenses have the best matchups in our playoff weeks, and do any of them play against my
  own players?
- Who backs up my running backs, going by carries and targets over the last two weeks?

The answers come from your league's data as of its last sync; the in-season tools say how old the rosters
are. What the platform does not publish (losing FAAB bids, the league's playoff tiebreaker) the server
leaves out rather than guess.

## Tools

The server has 20 read-only tools. Your assistant picks the right one from your question.

History (Pro, Premium and the Season Pass):

| Tool | What it gives |
|---|---|
| `list_my_leagues` | Your leagues on every platform: seasons, team count, scoring, your team, last sync |
| `get_league_overview` | Each season's setup, champion and runner-up; every franchise and its team name by season |
| `get_standings` | A season or all time; also the record against the weekly median and the all-play record |
| `get_matchups` | Weekly results and margins; with a week and a team, both lineups and the bench, with points |
| `get_roster` | A team's current roster, or the lineup it played in any week |
| `get_transactions` | Every add, drop, claim and trade with winning FAAB bids; trades by team; who gained most from trades; FAAB spent |
| `get_head_to_head` | All-time record between two teams, closest game and biggest blowout |
| `get_records` | The record book: high and low scores, blowouts, streaks, best and worst seasons, champions |
| `get_player` | One player's history in your league: who drafted him, every move, who rostered him, his points |
| `get_draft` | Every pick of a season's draft, price or keeper flag, and what each pick scored for that team |

In season:

| Tool | Plan | What it gives |
|---|---|---|
| `get_league_rules` | Pro | Scoring, lineup slots, waiver type and next run, FAAB budget, trade deadline, playoff format |
| `get_score_stats` | Pro | Score distributions by season, week or team; what a median game would change |
| `get_free_agents` | Premium | Free agents and waiver players with ranks, points estimates in your scoring, usage and trend |
| `lookup_players` | Premium | Up to 10 players: who rosters each here, news, schedule, ranks, trade-market value |
| `get_league_rosters` | Premium | Every team's needs, surplus, bye holes, FAAB left and waiver priority |
| `get_faab_market` | Premium | How your league bids, from its own winning bids; who else needs a player and their FAAB |
| `check_lineup` | Premium | Byes, injuries, empty slots and illegal IR slots, with the moves that fix them |
| `get_playoff_picture` | Pro | Seeds, playoff and bye odds from 1,000 simulations, magic numbers, remaining schedule |
| `get_defense_streaming` | Premium | Defenses ranked by upcoming matchups, and weeks they face your own players |
| `get_depth_by_usage` | Premium | Who backs up whom, by share of carries and targets over the last two weeks |

## Plans

The hosted server needs a paid plan. Pro, Premium and the Season Pass include the history tools, and Pro
also covers the league rules, score stats and playoff picture. The other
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
