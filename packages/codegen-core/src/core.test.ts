import { expect, it } from "vitest";
import { kotlinString, pascal, uniqueName } from "./index";

it("pascal", () => {
  expect(pascal("start workout")).toBe("StartWorkout");
  expect(pascal("9lives")).toBe("X9lives");
});
it("kotlin escaping", () => expect(kotlinString('a"$b\n')).toBe('"a\\"\\$b\\n"'));
it("unique", () => {
  const u = new Set<string>();
  expect([uniqueName("A", u), uniqueName("A", u)]).toEqual(["A", "A2"]);
});
