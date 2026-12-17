/**
 * Lab (not panel code): whole-region pictures of a page that scrolls in its own layer between the app header and the tab bar.
 * `createShooter({ out, shots, record })` returns the picture helpers of one lab run: pictures go to `out`, their names into
 * the `shots` set, and one check per picture into `record`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function createShooter({ out, shots, record }) {
  /**
   * One picture of a region next to `anchor`. The page scrolls in its own layer under the app header and above the tab bar,
   * so a picture of something taller than that layer would show the header and the bar over it. The viewport grows until the
   * layer holds `height` px, the layer scrolls the anchor to its top edge (no scrolling when it already sits there, so a hover,
   * a press or a focus stays), and the picture is a clip of the region (`clipOf` reads it, default: the anchor itself).
   * Throws when the region is not fully inside the layer: a picture that misses parts is not a picture of the region.
   */
  async function shoot(page, anchor, height, file, clipOf = () => anchor.boundingBox()) {
    const vp = page.viewportSize();
    const layerOf = `(${pageLayer.toString()})`;
    const grow = await anchor.evaluate(
      (el, [src, h]) => {
        const layer = eval(src)(el);
        return layer ? Math.max(0, Math.ceil(h - layer.clientHeight)) : 0;
      },
      [layerOf, height],
    );
    let clip;
    try {
      if (grow) await page.setViewportSize({ width: vp.width, height: vp.height + grow });
      const fit = await anchor.evaluate((el, src) => {
        const layer = eval(src)(el);
        if (layer) layer.scrollTop += el.getBoundingClientRect().top - layer.getBoundingClientRect().top;
        const r = (layer ?? document.documentElement).getBoundingClientRect();
        return { top: Math.max(0, r.top), bottom: Math.min(innerHeight, r.bottom) };
      }, layerOf);
      await page.waitForTimeout(350);
      clip = await clipOf();
      if (clip.y < fit.top - 1 || clip.y + clip.height > fit.bottom + 1)
        throw new Error(`${file}: the region does not fit between the header and the tab bar (${clip.y}..${clip.y + clip.height} in ${fit.top}..${fit.bottom})`);
      await page.screenshot({ path: join(out, file), clip, timeout: 60_000 });
    } finally {
      if (grow) await page.setViewportSize(vp);
    }
    // the PNG header holds the picture size: it must be the region's size, not a part of it
    const png = readFileSync(join(out, file));
    record(`${file}: the picture is as tall as the region`, png.readUInt32BE(20) === Math.round(clip.height), png.readUInt32BE(20), Math.round(clip.height));
    shots.add(file);
  }

  /** A whole-element picture. */
  async function snap(locator, file) {
    const box = await locator.boundingBox();
    await shoot(locator.page(), locator, box.height, file);
  }

  /** A picture of the whole kit section that keeps a hover, a press or a focus (nothing scrolls again). */
  async function stateShot(page, file) {
    await page.waitForTimeout(350);
    const section = page.locator("#switches");
    const box = await section.boundingBox();
    await shoot(page, section, box.height, file);
  }

  /** A picture of the union of some figures. */
  async function unionShot(page, selectors, file) {
    const union = (boxes) => {
      const left = Math.min(...boxes.map((b) => b.x));
      const top = Math.min(...boxes.map((b) => b.y));
      return { x: left, y: top, width: Math.max(...boxes.map((b) => b.x + b.width)) - left, height: Math.max(...boxes.map((b) => b.y + b.height)) - top };
    };
    const read = () => Promise.all(selectors.map((s) => page.locator(s).boundingBox())).then(union);
    await shoot(page, page.locator(selectors[0]), (await read()).height, file, read);
  }

  return { shoot, snap, stateShot, unionShot };
}

/** The nearest ancestor (through shadow roots) that scrolls: the page layer between the app header and the tab bar. Runs in the page. */
function pageLayer(el) {
  for (let n = el.parentNode ?? el.host; n; n = n.parentNode ?? n.host) {
    if (n instanceof Element && /auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return null;
}
