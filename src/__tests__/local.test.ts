import { describe, expect, it } from "vitest";
import { relay, req } from "./helpers.js";
import { VERSION } from "../version.js";

// With no key the relay answers on its own and never makes a request.

const MESSAGE = "Set FANTASYREWIND_API_KEY to a key from https://fantasyrewind.ai/settings?section=assistants";
const neverFetch = (async () => {
  throw new Error("the relay made a request with no key");
}) as unknown as typeof fetch;
const noKey = { url: "http://127.0.0.1:1/mcp", apiKey: undefined, fetch: neverFetch };

describe("no key set", () => {
  it("answers initialize locally with server info and the instruction to set the key", async () => {
    const { out } = await relay([req(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } })], noKey);

    expect(out).toEqual([
      {
        jsonrpc: "2.0",
        id: 1,
        result: {
          protocolVersion: "2025-06-18",
          capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
          serverInfo: { name: "fantasyrewind", title: "FantasyRewind", version: VERSION, websiteUrl: "https://fantasyrewind.ai" },
          instructions: MESSAGE,
        },
      },
    ]);
  });

  it("offers its newest protocol version when the client asks for an unknown one", async () => {
    const { out } = await relay([req(1, "initialize", { protocolVersion: "2099-01-01" })], noKey);

    expect((out[0].result as { protocolVersion: string }).protocolVersion).toBe("2025-11-25");
  });

  it("answers tools/list and prompts/list with empty lists, and ping with {}", async () => {
    const { out } = await relay([req(1, "tools/list"), req(2, "prompts/list"), req(3, "ping")], noKey);

    expect(out).toEqual([
      { jsonrpc: "2.0", id: 1, result: { tools: [] } },
      { jsonrpc: "2.0", id: 2, result: { prompts: [] } },
      { jsonrpc: "2.0", id: 3, result: {} },
    ]);
  });

  it("answers everything else with a -32001 error carrying the same sentence", async () => {
    const { out } = await relay([req(1, "tools/call", { name: "get_standings" }), req(2, "resources/list")], noKey);

    expect(out).toEqual([
      { jsonrpc: "2.0", id: 1, error: { code: -32001, message: MESSAGE } },
      { jsonrpc: "2.0", id: 2, error: { code: -32001, message: MESSAGE } },
    ]);
  });

  it("answers nothing to notifications", async () => {
    const { out } = await relay([JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })], noKey);

    expect(out).toEqual([]);
  });

  it("still rejects bad input the same way", async () => {
    const { out } = await relay(["nope", JSON.stringify([])], noKey);

    expect(out.map((m) => (m.error as { code: number }).code)).toEqual([-32700, -32600]);
  });
});
