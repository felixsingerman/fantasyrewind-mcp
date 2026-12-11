import { KEYS_URL } from "./config.js";
import { VERSION } from "./version.js";

// What the relay answers on its own when FANTASYREWIND_API_KEY is not set: it starts, lists nothing,
// and tells the user where to get a key, instead of failing to launch with an error the client hides.

export const NO_KEY_MESSAGE = `Set FANTASYREWIND_API_KEY to a key from ${KEYS_URL}`;
export const NO_KEY_ERROR_CODE = -32001;

const KNOWN_PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

type Json = Record<string, unknown>;

/**
 * The reply to one request when there is no key. `undefined` means send nothing (a notification).
 * `id` is the request's id; a message with no id (or no method) is a notification or a response.
 */
export function answerWithoutKey(message: Json): Json | undefined {
  if (typeof message.method !== "string" || message.id === undefined) return undefined;
  const id = message.id;
  const reply = (result: unknown): Json => ({ jsonrpc: "2.0", id, result });
  switch (message.method) {
    case "initialize": {
      const params = message.params as Json | undefined;
      const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      return reply({
        protocolVersion: KNOWN_PROTOCOLS.includes(asked) ? asked : KNOWN_PROTOCOLS[0],
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: "fantasyrewind", title: "FantasyRewind", version: VERSION, websiteUrl: "https://fantasyrewind.ai" },
        instructions: NO_KEY_MESSAGE,
      });
    }
    case "tools/list":
      return reply({ tools: [] });
    case "prompts/list":
      return reply({ prompts: [] });
    case "ping":
      return reply({});
    default:
      return { jsonrpc: "2.0", id, error: { code: NO_KEY_ERROR_CODE, message: NO_KEY_MESSAGE } };
  }
}
