# @fantasyrewind/mcp

Ask an AI assistant anything about your own fantasy football leagues, on your own FantasyRewind key:
history, standings, matchups, rosters, trades, FAAB, records, drafts. Read-only.

This package is a small stdio relay to the hosted FantasyRewind MCP server at
`https://api.fantasyrewind.ai/mcp`. It has no dependencies and does no fantasy logic of its own: it reads
one JSON-RPC message per line on stdin, sends each to the hosted server with your key, and writes each
answer as one line on stdout. New tools and prompts appear on the hosted server and show up here with no
package update.

## Do you need this?

Most people do not. The hosted server speaks Streamable HTTP, so any client that can connect by URL can
use it directly (see "Connect by URL" below). Clients that sign in with OAuth (such as claude.ai and
ChatGPT) use the same URL and need no key and no package, where FantasyRewind's sign-in is available.

Use this package when your client can only launch a local command, such as Claude Desktop.

## Get a key

Settings, AI assistants: https://fantasyrewind.ai/settings?section=assistants. A key reads only your own
leagues. The hosted server needs a paid plan (Pro or the Season Pass); without one, a tool call answers
with a message that says so.

## Privacy

Tools return team names, never a manager's real name, nickname or e-mail address. They are read-only: the
assistant can look at your leagues and cannot change anything in them. Nothing leaves your machine except
the messages your assistant sends to FantasyRewind, and the key is sent only in the `Authorization` header
of those requests (over https).

## Install (npm, on your machine)

Your MCP client starts the relay with `npx -y @fantasyrewind/mcp` and it reads the key from the
`FANTASYREWIND_API_KEY` environment variable. Needs Node 20 or later.

**Claude Desktop** (`claude_desktop_config.json`)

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

**Claude Code**

```bash
claude mcp add fantasyrewind -e FANTASYREWIND_API_KEY=YOUR_FANTASYREWIND_KEY -- npx -y @fantasyrewind/mcp
```

**Cursor** (`.cursor/mcp.json`): the same `mcpServers` block as Claude Desktop.

**VS Code** (`.vscode/mcp.json`): asks for the key when the server starts, so it is never written in the
file.

```json
{
  "inputs": [{ "type": "promptString", "id": "fantasyrewind-key", "description": "FantasyRewind key", "password": true }],
  "servers": {
    "fantasyrewind": {
      "command": "npx",
      "args": ["-y", "@fantasyrewind/mcp"],
      "env": { "FANTASYREWIND_API_KEY": "${input:fantasyrewind-key}" }
    }
  }
}
```

Any other client that launches a command works the same way: command `npx`, arguments
`-y @fantasyrewind/mcp`, environment `FANTASYREWIND_API_KEY`. On Windows, a client that cannot run `npx`
directly uses command `cmd` with arguments `/c npx -y @fantasyrewind/mcp`.

Without a key the relay still starts and lists no tools; its `initialize` answer tells the assistant to set
`FANTASYREWIND_API_KEY`.

## Connect by URL (no package)

The hosted server is at `https://api.fantasyrewind.ai/mcp` (Streamable HTTP, no session, one JSON-RPC
message per POST). Send your key as `Authorization: Bearer YOUR_FANTASYREWIND_KEY`.

**Claude Code**

```bash
claude mcp add --transport http fantasyrewind https://api.fantasyrewind.ai/mcp --header "Authorization: Bearer YOUR_FANTASYREWIND_KEY"
```

**Cursor** (`.cursor/mcp.json`)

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

## Try it

> Who has the best all-time record in my league?

The assistant lists your leagues, then asks for the standings across every season.

## How the relay behaves

- Each line on stdin is one JSON-RPC message. A line that is not JSON is answered with a `-32700` error and
  a JSON array (a batch) with `-32600`: the hosted server takes one message per request.
- Up to four requests are in flight at once; answers can arrive out of order, which JSON-RPC allows.
- A request that gets no answer in 60 seconds, or cannot reach the server, is answered with a `-32000`
  error that names the problem. The key is never in it.
- When your input closes, the relay waits for the requests still running, then exits.
- stdout carries only protocol. Everything else goes to stderr, and never the key.

## Settings

| Variable | What it does |
|---|---|
| `FANTASYREWIND_API_KEY` | Your key. Required for tools to work. |
| `FANTASYREWIND_MCP_URL` | Only to point at a local server or a test stub. Default `https://api.fantasyrewind.ai/mcp`. It must be https, or http on localhost: the key is sent in a header. |

Those are the only variables the relay reads.

## Keep your key safe

- Pass the key through your client's environment or secret store. Do not commit an MCP config that
  contains it.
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
