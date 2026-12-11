import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import { runRelay, type RelayOptions } from "../relay.js";

// A fake key: the tests prove it never shows up in any output.
export const KEY = "frk_fake_test_key_9f8e7d6c5b4a";

export interface Seen {
  method: string;
  url: string;
  headers: IncomingMessage["headers"];
  body: string;
}

export interface Stub {
  url: string;
  seen: Seen[];
  close: () => Promise<void>;
}

type Handler = (req: Seen, res: ServerResponse) => void | Promise<void>;

/** A local HTTP server standing in for api.fantasyrewind.ai/mcp. */
export async function startStub(handler: Handler): Promise<Stub> {
  const seen: Seen[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const entry: Seen = { method: req.method ?? "", url: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks).toString("utf8") };
      seen.push(entry);
      void Promise.resolve(handler(entry, res));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    seen,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

export function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

export const rpcOk = (id: unknown, result: unknown = {}) => ({ jsonrpc: "2.0", id, result });

/** The id of a request body the stub received. */
export const idOf = (seen: Seen): unknown => (JSON.parse(seen.body) as { id?: unknown }).id;

export interface RunResult {
  out: Array<Record<string, unknown>>;
  rawOut: string[];
  err: string[];
}

/** Feeds lines to the relay, ends stdin, and returns what it wrote. */
export async function relay(lines: string[], options: Partial<RelayOptions> & { url: string }): Promise<RunResult> {
  const input = new PassThrough();
  const rawOut: string[] = [];
  const err: string[] = [];
  const done = runRelay({
    apiKey: KEY,
    version: "9.9.9",
    input,
    write: (l) => rawOut.push(l),
    log: (t) => err.push(t),
    ...options,
  });
  for (const l of lines) input.write(`${l}\n`);
  input.end();
  await done;
  return { out: rawOut.map((l) => JSON.parse(l) as Record<string, unknown>), rawOut, err };
}

export const req = (id: unknown, method: string, params?: unknown): string => JSON.stringify({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) });
