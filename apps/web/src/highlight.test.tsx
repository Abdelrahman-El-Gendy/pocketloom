import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { highlightKotlin } from "./highlight";

it("classifies keywords, strings, numbers, types, annotations and comments", () => {
  const { container } = render(
    <pre>{highlightKotlin('@Composable\nfun Home() { Text("Hi", 16) } // done')}</pre>,
  );
  const cls = (c: string) => [...container.querySelectorAll(`.${c}`)].map((e) => e.textContent);
  expect(cls("tok-kw")).toContain("fun");
  expect(cls("tok-str")).toEqual(['"Hi"']);
  expect(cls("tok-num")).toEqual(["16"]);
  expect(cls("tok-type")).toEqual(expect.arrayContaining(["Home", "Text"]));
  expect(cls("tok-fn")).toEqual(["@Composable"]);
  expect(cls("tok-cmt")).toEqual(["// done"]);
  expect(container.textContent).toBe('@Composable\nfun Home() { Text("Hi", 16) } // done');
});
