/** Stylesheet readers of the frames component tests. */
/** The component's own stylesheet (the last entry, after the shared base styles). */
export function ownCss(cls: unknown): string {
  const list = [(cls as { styles: unknown }).styles].flat(3) as { cssText?: string }[];
  return list.at(-1)?.cssText ?? "";
}

export function cssOf(cls: unknown): string {
  return [(cls as { styles: unknown }).styles]
    .flat(3)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n");
}
