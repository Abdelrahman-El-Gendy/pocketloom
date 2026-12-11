import tokens from "./tokens.json";

export { tokens };
export type TokenName = keyof typeof tokens.light;
export const cssVar = (n: TokenName) => `var(--pl-${n})`;
