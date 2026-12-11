// The package version, read from package.json when tsup bundles (and by vitest from source).
// src/__tests__/package.test.ts keeps it equal to server.json.
import { version } from "../package.json";

export const VERSION: string = version;
