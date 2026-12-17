/**
 * The send action shows the longest words that fit its tile: the whole words, else "Senden" with its icon, else
 * "Senden" alone, else the icon (read after layout, one hovered or focused tile at a time). Marking the whole words
 * cut shows "Senden", so it is measured right after; all steps run before the next paint. A tile is measured again
 * only when its width or its words change: measuring shows the whole words for a moment, which would hide a focused
 * "Senden" and drop the keyboard focus on every render.
 */
export function fitSendButtons(root: ParentNode, memo: WeakMap<Element, string>): void {
  type Btn = HTMLElement & { updateComplete: Promise<unknown>; icon: string };
  const overflows = (btn: Element | null | undefined): boolean => {
    const label = btn?.shadowRoot?.querySelector<HTMLElement>(".label");
    return !!label && label.scrollWidth > label.clientWidth + 1;
  };
  for (const full of root.querySelectorAll<Btn>(".actions af-button.send")) {
    const mid = full.nextElementSibling;
    const midBtn = mid?.querySelector<Btn>("af-button");
    void Promise.all([full.updateComplete, midBtn?.updateComplete]).then(async () => {
      const fit = `${full.parentElement?.clientWidth ?? 0}|${full.textContent ?? ""}`;
      if (memo.get(full) === fit) return;
      memo.set(full, fit);
      full.classList.remove("cut");
      mid?.classList.remove("cut");
      if (!midBtn) return;
      midBtn.icon = "send";
      await midBtn.updateComplete;
      if (!overflows(full)) return;
      full.classList.add("cut");
      if (!overflows(midBtn)) return;
      midBtn.icon = "";
      await midBtn.updateComplete;
      if (!overflows(midBtn)) return;
      midBtn.icon = "send";
      mid?.classList.add("cut");
    });
  }
}
