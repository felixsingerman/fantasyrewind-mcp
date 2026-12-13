import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { VERSION } from "../version.js";

// One version everywhere: package.json, the registry's server.json (twice), and what the relay tells
// a client. The registry rejects a server.json whose version differs from the published package's.

const read = (rel: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8"));
const pkg = read("package.json");
const serverJson = read("server.json");

describe("version sync", () => {
  it("package.json, server.json and the package entry in server.json match", () => {
    expect(serverJson.version).toBe(pkg.version);
    expect(serverJson.packages).toHaveLength(1);
    expect(serverJson.packages[0].version).toBe(pkg.version);
    expect(VERSION).toBe(pkg.version);
    expect(pkg.version).toBe("0.1.1");
  });

  it("server.json names the npm package and the mcpName the registry checks", () => {
    expect(serverJson.packages[0]).toMatchObject({ registryType: "npm", identifier: pkg.name, transport: { type: "stdio" } });
    expect(pkg.name).toBe("@fantasyrewind/mcp");
    expect(pkg.mcpName).toBe("ai.fantasyrewind/fantasyrewind");
    expect(serverJson.name).toBe(pkg.mcpName);
  });

  it("server.json asks for the user's key, secret and required, and nothing else", () => {
    expect(serverJson.packages[0].environmentVariables).toEqual([
      expect.objectContaining({ name: "FANTASYREWIND_API_KEY", isRequired: true, isSecret: true }),
    ]);
    expect(JSON.stringify(serverJson)).not.toMatch(/frk_[A-Za-z0-9]/);
  });

  it("lists the hosted server as a streamable-http remote with a secret Authorization header and no key written", () => {
    expect(serverJson.remotes).toHaveLength(1);
    const [remote] = serverJson.remotes;
    expect(remote).toMatchObject({ type: "streamable-http", url: "https://api.fantasyrewind.ai/mcp" });
    expect(remote.headers).toEqual([
      expect.objectContaining({
        name: "Authorization",
        isSecret: true,
        value: "Bearer {fantasyrewind_key}",
        variables: { fantasyrewind_key: expect.objectContaining({ isSecret: true }) },
      }),
    ]);
    expect(new URL(remote.url).host).toBe("api.fantasyrewind.ai");
  });

  it("the registry's limits hold: a description under 100 characters, a semver version", () => {
    expect(serverJson.description.length).toBeLessThan(100);
    expect(serverJson.version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("package.json", () => {
  it("is an ES module with a bin and only what belongs in the tarball", () => {
    expect(pkg.type).toBe("module");
    expect(pkg.bin).toEqual({ "fantasyrewind-mcp": "dist/cli.js" });
    expect(pkg.files).toEqual(["dist", "README.md", "server.json", "LICENSE"]);
    expect(pkg.license).toBe("MIT");
    expect(pkg.engines.node).toBe(">=20");
    expect(pkg.scripts.prepublishOnly).toBe("npm run typecheck && npm run build");
  });

  it("has no runtime dependencies", () => {
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.peerDependencies).toBeUndefined();
    expect(pkg.optionalDependencies).toBeUndefined();
  });

  it("pins every dev dependency to an exact version", () => {
    expect(Object.keys(pkg.devDependencies).sort()).toEqual(["@types/node", "tsup", "typescript", "vitest"]);
    for (const [name, range] of Object.entries(pkg.devDependencies)) expect(range, name).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("has a glama.json at the repo root in Glama's format", () => {
    expect(read("glama.json")).toEqual({
      $schema: "https://glama.ai/mcp/schemas/server.json",
      maintainers: ["felixsingerman"],
    });
  });

  it("ships a LICENSE that is MIT", () => {
    const text = readFileSync(fileURLToPath(new URL("../../LICENSE", import.meta.url)), "utf8");
    expect(text).toMatch(/^MIT License/);
  });
});
