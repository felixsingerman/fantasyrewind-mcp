import { afterEach, describe, expect, it } from "vitest";
import { idOf, json, KEY, relay, req, rpcOk, startStub, type Stub } from "./helpers.js";

let stub: Stub | undefined;
afterEach(async () => {
  await stub?.close();
  stub = undefined;
});

describe("one message per POST", () => {
  it("POSTs the line as it came, with the headers the hosted server expects, and writes the 200 body as one line", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r), { tools: [{ name: "get_standings" }] })));

    const { out, rawOut } = await relay([req(1, "tools/list")], { url: stub.url });

    expect(stub.seen).toHaveLength(1);
    const [seen] = stub.seen;
    expect(seen.method).toBe("POST");
    expect(seen.body).toBe(req(1, "tools/list"));
    expect(seen.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(seen.headers["content-type"]).toBe("application/json");
    expect(seen.headers.accept).toBe("application/json, text/event-stream");
    expect(seen.headers["user-agent"]).toBe("fantasyrewind-mcp/9.9.9");
    expect(out).toEqual([rpcOk(1, { tools: [{ name: "get_standings" }] })]);
    expect(rawOut[0]).not.toContain("\n");
  });

  it("writes a pretty-printed 200 body as a single line", async () => {
    stub = await startStub((r, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(rpcOk(idOf(r), { a: 1 }), null, 2));
    });

    const { rawOut } = await relay([req(1, "ping")], { url: stub.url });

    expect(rawOut).toEqual(['{"jsonrpc":"2.0","id":1,"result":{"a":1}}']);
  });

  it("ignores blank lines and tolerates CRLF", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));

    const { out } = await relay(["", `${req(1, "ping")}\r`, "   "], { url: stub.url });

    expect(stub.seen).toHaveLength(1);
    expect(out).toEqual([rpcOk(1)]);
  });

  it("keeps string, numeric and null ids intact", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));

    const { out } = await relay([req("abc", "ping"), req(7, "ping")], { url: stub.url });

    expect(out.map((m) => m.id).sort()).toEqual([7, "abc"]);
  });
});

describe("202 and notifications", () => {
  it("writes nothing for a 202", async () => {
    stub = await startStub((_r, res) => {
      res.writeHead(202);
      res.end();
    });

    const { out, err } = await relay([JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })], { url: stub.url });

    expect(stub.seen).toHaveLength(1);
    expect(out).toEqual([]);
    expect(err).toEqual([]);
  });

  it("writes no error for a failed notification, only a line on stderr", async () => {
    stub = await startStub((_r, res) => json(res, 401, { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized" } }));

    const { out, err } = await relay([JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })], { url: stub.url });

    expect(out).toEqual([]);
    expect(err.join("\n")).toContain("HTTP 401");
  });
});

describe("bad input", () => {
  it("answers invalid JSON with -32700 and id null, and never POSTs it", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));

    const { out } = await relay(["{not json"], { url: stub.url });

    expect(stub.seen).toHaveLength(0);
    expect(out).toEqual([{ jsonrpc: "2.0", id: null, error: { code: -32700, message: expect.any(String) } }]);
  });

  it("answers a JSON array (a batch) with -32600 and id null, and never POSTs it", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));

    const { out } = await relay([JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "ping" }])], { url: stub.url });

    expect(stub.seen).toHaveLength(0);
    expect(out).toEqual([{ jsonrpc: "2.0", id: null, error: { code: -32600, message: expect.stringContaining("Batches") } }]);
  });

  it("answers a JSON scalar with -32600", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));

    const { out } = await relay(["42", '"hello"'], { url: stub.url });

    expect(stub.seen).toHaveLength(0);
    expect(out.map((m) => (m.error as { code: number }).code)).toEqual([-32600, -32600]);
  });
});

describe("HTTP errors", () => {
  it("writes a 4xx JSON-RPC envelope, replacing id null with the request's id", async () => {
    stub = await startStub((_r, res) => json(res, 401, { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized. Get a key at https://fantasyrewind.ai/settings" } }));

    const { out } = await relay([req(5, "tools/list")], { url: stub.url });

    expect(out).toEqual([{ jsonrpc: "2.0", id: 5, error: { code: -32001, message: "Unauthorized. Get a key at https://fantasyrewind.ai/settings" } }]);
  });

  it("writes a 5xx JSON-RPC envelope and keeps an id the server already set", async () => {
    stub = await startStub((_r, res) => json(res, 503, { jsonrpc: "2.0", id: 5, error: { code: -32603, message: "Try later" } }));

    const { out } = await relay([req(5, "ping")], { url: stub.url });

    expect(out).toEqual([{ jsonrpc: "2.0", id: 5, error: { code: -32603, message: "Try later" } }]);
  });

  it("replaces a null id when the request id is a string", async () => {
    stub = await startStub((_r, res) => json(res, 429, { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Slow down" } }, { "Retry-After": "10" }));

    const { out } = await relay([req("req-1", "tools/call", { name: "x" })], { url: stub.url });

    expect(out[0]).toMatchObject({ id: "req-1", error: { message: "Slow down" } });
  });

  it("turns a non-JSON error page into a -32000 error with the request's id", async () => {
    stub = await startStub((_r, res) => {
      res.writeHead(502, { "Content-Type": "text/html" });
      res.end("<html>Bad gateway</html>");
    });

    const { out } = await relay([req(3, "ping")], { url: stub.url });

    expect(out).toEqual([{ jsonrpc: "2.0", id: 3, error: { code: -32000, message: expect.stringContaining("HTTP 502") } }]);
  });

  it("turns a JSON error body that is not a JSON-RPC envelope into a -32000 error", async () => {
    stub = await startStub((_r, res) => json(res, 500, { detail: "boom" }));

    const { out } = await relay([req(3, "ping")], { url: stub.url });

    expect(out).toEqual([{ jsonrpc: "2.0", id: 3, error: { code: -32000, message: expect.stringContaining("HTTP 500") } }]);
  });

  it("turns a 200 with a non-JSON body into a -32000 error", async () => {
    stub = await startStub((_r, res) => {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("hello");
    });

    const { out } = await relay([req(3, "ping")], { url: stub.url });

    expect(out).toEqual([{ jsonrpc: "2.0", id: 3, error: { code: -32000, message: expect.stringContaining("not JSON-RPC") } }]);
  });

  it("does not follow a redirect (the key stays with the host it was meant for)", async () => {
    const other = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));
    stub = await startStub((_r, res) => {
      res.writeHead(307, { Location: other.url });
      res.end();
    });

    const { out } = await relay([req(3, "ping")], { url: stub.url });
    await other.close();

    expect(other.seen).toHaveLength(0);
    expect(out[0]).toMatchObject({ id: 3, error: { code: -32000 } });
  });
});

describe("network failures", () => {
  it("answers a refused connection with -32000, naming the problem and not the key", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));
    const url = stub.url;
    await stub.close();
    stub = undefined;

    const { out, rawOut, err } = await relay([req(9, "ping")], { url });

    expect(out).toEqual([{ jsonrpc: "2.0", id: 9, error: { code: -32000, message: expect.stringContaining("Could not reach FantasyRewind") } }]);
    expect([...rawOut, ...err].join("\n")).not.toContain(KEY);
  });

  it("answers a request that outlives the timeout with -32000", async () => {
    stub = await startStub(() => new Promise<void>(() => {})); // never answers

    const { out } = await relay([req(9, "ping")], { url: stub.url, timeoutMs: 150 });

    expect(out).toEqual([{ jsonrpc: "2.0", id: 9, error: { code: -32000, message: expect.stringContaining("did not answer") } }]);
  });

  it("never writes a library's error text, which may hold a header value", async () => {
    const boom = async () => {
      throw new TypeError(`bad header value ${KEY}`);
    };

    const { rawOut, err } = await relay([req(1, "ping")], { url: "http://127.0.0.1:1/mcp", fetch: boom as unknown as typeof fetch });

    expect([...rawOut, ...err].join("\n")).not.toContain(KEY);
    expect(JSON.parse(rawOut[0])).toMatchObject({ id: 1, error: { code: -32000 } });
  });

  it("redacts the key from a server reply that echoes it", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r), { echoed: `Bearer ${KEY}` })));

    const { rawOut } = await relay([req(1, "ping")], { url: stub.url });

    expect(rawOut.join("\n")).not.toContain(KEY);
    expect(rawOut[0]).toContain("[key]");
  });
});

describe("event streams", () => {
  it("writes each data event of a text/event-stream reply as its own line", async () => {
    stub = await startStub((r, res) => {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(`event: message\ndata: ${JSON.stringify(rpcOk(idOf(r), { n: 1 }))}\n\n`);
    });

    const { out } = await relay([req(4, "ping")], { url: stub.url });

    expect(out).toEqual([rpcOk(4, { n: 1 })]);
  });
});

describe("protocol version memory", () => {
  it("sends MCP-Protocol-Version after initialize, the one the server returned, and not on initialize itself", async () => {
    stub = await startStub((r, res) => {
      const body = JSON.parse(r.body) as { id: number; method: string };
      if (body.method === "initialize") return json(res, 200, rpcOk(body.id, { protocolVersion: "2025-06-18" }));
      return json(res, 200, rpcOk(body.id));
    });

    const input = await relayTwo(stub.url);
    expect(input.seen[0].headers["mcp-protocol-version"]).toBeUndefined();
    expect(input.seen[1].headers["mcp-protocol-version"]).toBe("2025-06-18");
    expect(input.seen[2].headers["mcp-protocol-version"]).toBe("2025-06-18");
  });

  it("sends no version header before any initialize has been answered", async () => {
    stub = await startStub((r, res) => json(res, 200, rpcOk(idOf(r))));

    await relay([req(1, "tools/list")], { url: stub.url });

    expect(stub.seen[0].headers["mcp-protocol-version"]).toBeUndefined();
  });

  async function relayTwo(url: string) {
    const seen: Array<{ headers: Record<string, string | string[] | undefined> }> = [];
    const wrapped: typeof fetch = async (input, init) => {
      seen.push({ headers: Object.fromEntries(Object.entries(init?.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v as string])) });
      return fetch(input, init);
    };
    await relay([req(1, "initialize"), req(2, "tools/list"), req(3, "tools/list")], { url, maxInFlight: 1, fetch: wrapped });
    return { seen: seen.map((s) => ({ headers: s.headers })) };
  }
});

describe("concurrency and ordering", () => {
  it("runs up to four requests at once, never more, and answers every one", async () => {
    let active = 0;
    let peak = 0;
    stub = await startStub(async (r, res) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 80));
      active -= 1;
      json(res, 200, rpcOk(idOf(r)));
    });

    const ids = Array.from({ length: 10 }, (_, i) => i + 1);
    const { out } = await relay(ids.map((i) => req(i, "ping")), { url: stub.url });

    expect(peak).toBe(4);
    expect(out.map((m) => m.id).sort((a, b) => (a as number) - (b as number))).toEqual(ids);
  });

  it("lets a fast response overtake a slow one (JSON-RPC allows it)", async () => {
    stub = await startStub(async (r, res) => {
      const id = idOf(r) as number;
      if (id === 1) await new Promise((resolve) => setTimeout(resolve, 200));
      json(res, 200, rpcOk(id));
    });

    const { out } = await relay([req(1, "ping"), req(2, "ping")], { url: stub.url });

    expect(out.map((m) => m.id)).toEqual([2, 1]);
  });

  it("waits for in-flight requests when stdin closes before it returns", async () => {
    stub = await startStub(async (r, res) => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      json(res, 200, rpcOk(idOf(r)));
    });

    const { out } = await relay([req(1, "ping")], { url: stub.url });

    expect(out).toEqual([rpcOk(1)]);
  });

  it("respects a smaller maxInFlight", async () => {
    let active = 0;
    let peak = 0;
    stub = await startStub(async (r, res) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 40));
      active -= 1;
      json(res, 200, rpcOk(idOf(r)));
    });

    await relay([req(1, "ping"), req(2, "ping"), req(3, "ping")], { url: stub.url, maxInFlight: 1 });

    expect(peak).toBe(1);
  });
});
