import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

interface PackageManifest {
  engines?: {
    node?: string;
  };
  exports?: Record<string, unknown>;
  name?: string;
  private?: boolean;
  type?: string;
}

const manifest = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as PackageManifest;

describe("SDK package contract", () => {
  it("targets the expected package and runtime", () => {
    expect(manifest).toMatchObject({
      name: "dexora-agent-sdk",
      private: true,
      type: "module",
      engines: {
        node: ">=22",
      },
    });
  });

  it("publishes one portable root and three subpath modules", () => {
    expect(Object.keys(manifest.exports ?? {})).toEqual([
      ".",
      "./openai",
      "./anthropic",
      "./testing",
    ]);
  });
});
