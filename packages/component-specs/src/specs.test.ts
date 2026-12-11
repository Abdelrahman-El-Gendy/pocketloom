import { NodeType } from "@pocketloom/ppm";
import { expect, it } from "vitest";
import { specs } from "./index";

it("every node type has exactly one spec", () => {
  expect(Object.keys(specs).sort()).toEqual([...NodeType.options].sort());
  for (const [k, s] of Object.entries(specs)) expect(s.type).toBe(k);
});
