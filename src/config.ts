// The only place the environment is read: FANTASYREWIND_API_KEY (the user's own key, and nothing
// else: no key from any other variable) and FANTASYREWIND_MCP_URL, only to point at a local API or
// a test stub, under the guard in checkBaseUrl. config.test.ts fails if another name appears in
// these sources.

export const DEFAULT_MCP_URL = "https://api.fantasyrewind.ai/mcp";
export const KEYS_URL = "https://fantasyrewind.ai/settings?section=assistants";

export interface Config {
  /** The user's FantasyRewind key, or undefined when FANTASYREWIND_API_KEY is unset or blank. */
  apiKey?: string;
  /** The endpoint to relay to: FANTASYREWIND_MCP_URL when set, otherwise the hosted server. */
  url: string;
}

type Env = Record<string, string | undefined>;

export function readConfig(env: Env = process.env): Config {
  const apiKey = env.FANTASYREWIND_API_KEY?.trim() || undefined;
  const url = env.FANTASYREWIND_MCP_URL?.trim() || DEFAULT_MCP_URL;
  return { apiKey, url };
}

/**
 * The key goes in an Authorization header, so it only travels over https, or to this machine (a
 * local API or a test stub). Anything else is refused before a key is sent in the clear.
 */
export function checkBaseUrl(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error("FANTASYREWIND_MCP_URL is not a URL.");
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error("FANTASYREWIND_MCP_URL must be https (or http on localhost): the key is sent in a header.");
  }
  return baseUrl;
}
