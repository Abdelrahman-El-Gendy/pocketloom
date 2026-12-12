import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadDotEnv } from "../src/env";

const KEY = "POCKETLOOM_TEST_DOTENV";
afterEach(() => {
  delete process.env[KEY];
});

describe("loadDotEnv", () => {
  it("does nothing when there is no file (a container passes real environment variables)", () => {
    expect(() => loadDotEnv(join(tmpdir(), "no-such-dir", ".env"))).not.toThrow();
  });
  it("loads variables from a file that exists", () => {
    const file = join(mkdtempSync(join(tmpdir(), "dotenv-")), ".env");
    writeFileSync(file, `${KEY}=from-file\n`);
    loadDotEnv(file);
    expect(process.env[KEY]).toBe("from-file");
  });
  it("never overrides a variable that is already set", () => {
    const file = join(mkdtempSync(join(tmpdir(), "dotenv-")), ".env");
    writeFileSync(file, `${KEY}=from-file\n`);
    process.env[KEY] = "from-environment";
    loadDotEnv(file);
    expect(process.env[KEY]).toBe("from-environment");
  });
});
