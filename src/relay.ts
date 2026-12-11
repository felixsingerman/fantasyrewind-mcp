import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { answerWithoutKey } from "./local.js";

// The relay: newline-delimited JSON-RPC in on stdin, one HTTPS POST per message to the hosted
// FantasyRewind /mcp endpoint, one line out on stdout per response. The hosted server is stateless
// (one message per POST, no session), so there is nothing to keep here except the protocol version
// the server chose at `initialize`. Nothing is read from the environment in this file.

export const MAX_IN_FLIGHT = 4;
export const REQUEST_TIMEOUT_MS = 60_000;

export const PARSE_ERROR = -32700;
export const INVALID_REQUEST = -32600;
export const RELAY_ERROR = -32000;

export interface RelayOptions {
  /** The endpoint to POST to (already checked by config.checkBaseUrl). */
  url: string;
  /** The user's key. With none, the relay answers on its own (see local.ts) and never makes a request. */
  apiKey?: string;
  /** The package version, for the User-Agent. */
  version: string;
  /** JSON-RPC lines come from here (stdin). */
  input: Readable;
  /** Receives one JSON-RPC message, without the newline (stdout). */
  write: (line: string) => void;
  /** Receives diagnostics (stderr). Never protocol, never the key. */
  log: (text: string) => void;
  fetch?: typeof fetch;
  timeoutMs?: number;
  maxInFlight?: number;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads `input` to its end, relaying every message, and resolves once every request has been answered. */
export async function runRelay(options: RelayOptions): Promise<void> {
  const { url, apiKey, version, input, write, log } = options;
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const maxInFlight = options.maxInFlight ?? MAX_IN_FLIGHT;

  // The key must never reach either output, whatever a server or a library puts in a string.
  const redact = (text: string): string => (apiKey ? text.split(apiKey).join("[key]") : text);
  const emit = (message: unknown): void => write(redact(JSON.stringify(message)));
  const note = (text: string): void => log(redact(text));
  const fail = (id: unknown, code: number, message: string): void =>
    emit({ jsonrpc: "2.0", id, error: { code, message } });

  let protocolVersion: string | undefined;

  async function post(message: Json, body: string, isRequest: boolean): Promise<void> {
    const id = message.id;
    const method = message.method;
    // A notification or a response has no reply to carry an error: say it on stderr only.
    const problem = (code: number, text: string): void => (isRequest ? fail(id, code, text) : note(`fantasyrewind-mcp: ${text}`));

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "User-Agent": `fantasyrewind-mcp/${version}`,
    };
    if (protocolVersion && method !== "initialize") headers["MCP-Protocol-Version"] = protocolVersion;

    let response: Response;
    let text: string;
    try {
      response = await doFetch(url, {
        method: "POST",
        headers,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      text = await response.text();
    } catch (err) {
      return problem(RELAY_ERROR, describeNetworkError(err, timeoutMs));
    }

    if (response.status === 202) return;

    const contentType = response.headers.get("content-type") ?? "";
    const messages = contentType.includes("text/event-stream") ? parseEventStream(text) : parseJson(text);
    if (messages === undefined) {
      return problem(RELAY_ERROR, `FantasyRewind answered HTTP ${response.status} with something that is not JSON-RPC.`);
    }

    if (response.status >= 400) {
      const [envelope] = messages;
      if (messages.length === 1 && isObject(envelope) && envelope.jsonrpc === "2.0" && isObject(envelope.error)) {
        // The hosted server answers HTTP-level failures with `id: null`; the client is waiting on this request's id.
        if (isRequest && (envelope.id === null || envelope.id === undefined)) envelope.id = id;
        if (isRequest) emit(envelope);
        else note(`fantasyrewind-mcp: HTTP ${response.status}: ${String((envelope.error as Json).message ?? "error")}`);
        return;
      }
      return problem(RELAY_ERROR, `FantasyRewind answered HTTP ${response.status} with something that is not JSON-RPC.`);
    }

    if (response.status !== 200) {
      return problem(RELAY_ERROR, `FantasyRewind answered HTTP ${response.status}.`);
    }

    for (const reply of messages) {
      if (!isObject(reply)) return problem(RELAY_ERROR, "FantasyRewind answered with something that is not a JSON-RPC message.");
    }
    if (method === "initialize") {
      const result = isObject(messages[0]) && isObject(messages[0].result) ? messages[0].result : undefined;
      if (typeof result?.protocolVersion === "string") protocolVersion = result.protocolVersion;
    }
    for (const reply of messages) emit(reply);
  }

  async function handleLine(line: string): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return fail(null, PARSE_ERROR, "Parse error: the line is not valid JSON.");
    }
    if (Array.isArray(parsed)) return fail(null, INVALID_REQUEST, "Batches are not supported: send one JSON-RPC message per line.");
    if (!isObject(parsed)) return fail(null, INVALID_REQUEST, "Invalid request: a JSON-RPC message is a JSON object.");

    const isRequest = typeof parsed.method === "string" && "id" in parsed;
    if (!apiKey) {
      const reply = answerWithoutKey(parsed);
      if (reply) emit(reply);
      return;
    }
    return post(parsed, line, isRequest);
  }

  // At most maxInFlight requests at once; the next line is not taken from stdin until a slot is free.
  let active = 0;
  const waiting: Array<() => void> = [];
  const acquire = async (): Promise<void> => {
    if (active < maxInFlight) {
      active += 1;
      return;
    }
    await new Promise<void>((resolve) => waiting.push(resolve));
  };
  const release = (): void => {
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  };

  const pending = new Set<Promise<void>>();
  const lines = createInterface({ input, crlfDelay: Infinity });
  for await (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    await acquire();
    const task: Promise<void> = handleLine(line)
      .catch((err: unknown) => note(`fantasyrewind-mcp: unexpected error: ${err instanceof Error ? err.name : "unknown"}`))
      .finally(() => {
        release();
        pending.delete(task);
      });
    pending.add(task);
  }
  await Promise.all(pending);
}

function parseJson(text: string): unknown[] | undefined {
  try {
    return [JSON.parse(text)];
  } catch {
    return undefined;
  }
}

/** The JSON of each `data:` event of a text/event-stream body; undefined when there is none or one is not JSON. */
function parseEventStream(text: string): unknown[] | undefined {
  const out: unknown[] = [];
  for (const event of text.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) continue;
    try {
      out.push(JSON.parse(data));
    } catch {
      return undefined;
    }
  }
  return out.length > 0 ? out : undefined;
}

/** A sentence about a failed request. Built from the error's kind and code, never its message (a library may put a header value there). */
function describeNetworkError(err: unknown, timeoutMs: number): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "TimeoutError" || name === "AbortError") return `FantasyRewind did not answer within ${Math.round(timeoutMs / 1000)} seconds.`;
  const cause = err instanceof Error ? (err as { cause?: unknown }).cause : undefined;
  const code = isObject(cause) && typeof cause.code === "string" ? cause.code : undefined;
  if (code) return `Could not reach FantasyRewind (${code}).`;
  return "Could not reach FantasyRewind (network error).";
}
