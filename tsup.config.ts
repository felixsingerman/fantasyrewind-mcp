import { defineConfig } from "tsup";

// One bundled file: the package has no runtime dependencies, so there is nothing to keep external.
export default defineConfig({
  entry: { cli: "src/cli.ts" },
  format: ["esm"],
  target: "node20",
  platform: "node",
  clean: true,
  sourcemap: false,
  dts: false,
});
