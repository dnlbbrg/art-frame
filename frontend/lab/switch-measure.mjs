/**
 * Runs in the page (a lab file, not panel code): measures every switch and checkbox of the kit section `#switches`
 * (sizes, the knob's inset, fills, edges, roles) and lists every element inside them that paints the accent colour.
 * The red error edge of `error-*` is the one named exception (D3): the track border there is not read. Self-contained:
 * the lab passes its source to the browser.
 */
export function measureSwitches(root, accentColour) {
  const box = (el) => el.getBoundingClientRect();
  const switches = [];
  for (const host of root.querySelectorAll("af-switch")) {
    const id = host.closest("figure").dataset.case;
    const sr = host.shadowRoot;
    const track = sr.querySelector(".track");
    const part = sr.querySelector(".knob") ?? sr.querySelector(".spin");
    const t = box(track);
    const k = box(part);
    const cs = getComputedStyle(track);
    switches.push({
      id,
      checked: host.hasAttribute("checked"),
      busy: host.hasAttribute("busy"),
      trackSize: [t.width, t.height],
      knobSize: [k.width, k.height],
      inset: { left: k.left - t.left, right: t.right - k.right, top: k.top - t.top, bottom: t.bottom - k.bottom },
      rowHeight: box(host).height,
      hasKnob: !!sr.querySelector(".knob"),
      hasSpinner: !!sr.querySelector("af-spinner"),
      fill: cs.backgroundColor,
      edgeWidth: cs.borderTopWidth,
      edgeColour: cs.borderTopColor,
      role: sr.querySelector("button")?.getAttribute("role"),
      ariaChecked: sr.querySelector("button")?.getAttribute("aria-checked"),
    });
  }
  const checkboxes = [...root.querySelectorAll("af-checkbox")].map((host) => {
    const b = box(host.shadowRoot.querySelector(".box"));
    return { id: host.closest("figure").dataset.case, boxSize: [b.width, b.height], rowHeight: box(host.shadowRoot.querySelector(".row")).height };
  });
  // red is not in the control: no element of any switch or checkbox paints the accent (the error edge is the named exception)
  const accentHits = [];
  const props = ["backgroundColor", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor", "color"];
  const walk = (rootNode, label, skipTrackBorder) => {
    for (const el of rootNode.querySelectorAll("*")) {
      const cs = getComputedStyle(el);
      for (const p of props) {
        if (skipTrackBorder && el.classList.contains("track") && p.startsWith("border")) continue;
        if (cs[p] === accentColour) accentHits.push(`${label} ${el.localName}${el.className ? "." + el.className : ""} ${p}`);
      }
      if (el.shadowRoot) walk(el.shadowRoot, label, false);
    }
  };
  for (const host of root.querySelectorAll("af-switch, af-checkbox")) {
    const id = host.closest("figure").dataset.case;
    walk(host.shadowRoot, `${host.localName}[${id}]`, host.localName === "af-switch" && id.startsWith("error-"));
  }
  return { switches, checkboxes, accentHits };
}
