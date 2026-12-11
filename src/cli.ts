#!/usr/bin/env node
import { checkBaseUrl, KEYS_URL, readConfig } from "./config.js";
import { runRelay } from "./relay.js";
import { VERSION } from "./version.js";

// `npx -y @fantasyrewind/mcp`: relays stdio JSON-RPC to the hosted FantasyRewind server. stdout
// carries only the protocol, so everything we say goes to stderr, and never the key.

const HELP = `fantasyrewind-mcp ${VERSION}: FantasyRewind for MCP clients (stdio relay to the hosted server).

Set FANTASYREWIND_API_KEY to your FantasyRewind key (Settings, AI assistants:
${KEYS_URL}), then add this to your MCP client:

  command: npx    args: -y @fantasyrewind/mcp

Read-only; needs a paid plan. Docs: https://fantasyrewind.ai/mcp
`;

const args = process.argv.slice(2);
if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write(`${VERSION}\n`);
} else if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(HELP);
} else {
  const { apiKey, url } = readConfig();
  // Checked now, not on the first message: a key must not be sent over plain http to another host.
  try {
    checkBaseUrl(url);
  } catch (err) {
    console.error(`fantasyrewind-mcp: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
  const stop = () => process.exit(0);
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  // A reader that has gone away must not crash the relay with an unhandled EPIPE.
  process.stdout.on("error", () => process.exit(0));

  console.error(
    apiKey
      ? `fantasyrewind-mcp ${VERSION} ready on stdio`
      : `fantasyrewind-mcp ${VERSION} ready on stdio. FANTASYREWIND_API_KEY is not set: no tools are listed until it is (get a key: ${KEYS_URL})`,
  );
  if (apiKey && !apiKey.startsWith("frk_")) {
    console.error("fantasyrewind-mcp: FANTASYREWIND_API_KEY does not look like a FantasyRewind key (they start with frk_); sending it anyway.");
  }
  await runRelay({
    url,
    apiKey,
    version: VERSION,
    input: process.stdin,
    write: (line) => void process.stdout.write(`${line}\n`),
    log: (text) => console.error(text),
  });
  process.exitCode = 0;
}
