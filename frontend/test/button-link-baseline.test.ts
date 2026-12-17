import { expect, it } from "vitest";
import { AfButton } from "../src/components/af-button";
import { flatCss } from "./support/css-text";

it("a link button stands on the baseline of the sentence it ends, every other variant is centred in its row", () => {
  const css = flatCss((AfButton as unknown as { elementStyles: { cssText: string }[] }).elementStyles.map((s) => s.cssText).join("\n"));
  const base = css.indexOf("vertical-align: middle");
  const link = css.search(/:host\(\[variant="link"\]\) \{\s*vertical-align: baseline;/);
  expect(base).toBeGreaterThan(0);
  expect(link).toBeGreaterThan(base);
});
