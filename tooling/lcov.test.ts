import { describe, expect, it } from "vitest";
import { prefixLcov } from "./lcov";

describe("prefixLcov", () => {
  it("makes source paths relative to the repository root", () => {
    const out = prefixLcov(
      "TN:\nSF:src/index.ts\nDA:1,1\nend_of_record\nSF:./src/a.ts\nend_of_record\n",
      "packages/ppm",
    );
    expect(out).toContain("SF:packages/ppm/src/index.ts");
    expect(out).toContain("SF:packages/ppm/src/a.ts");
    expect(out).toContain("DA:1,1");
  });
  it("leaves absolute paths alone and ignores a trailing slash on the directory", () => {
    expect(prefixLcov("SF:/abs/x.ts\n", "apps/web/")).toBe("SF:/abs/x.ts\n");
    expect(prefixLcov("SF:src/x.ts\n", "apps/web/")).toBe("SF:apps/web/src/x.ts\n");
  });
});
