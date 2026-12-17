/**
 * Checks of the motion lab that need no browser, so a unit test can prove they catch what they
 * should (test/motion-checks.test.ts).
 */

/**
 * Scroll jumps: a layer that stays on screen must never jump more than 40 px
 * between two samples. The one exemption: a view that restores a remembered position marks it on
 * its own layer (`restore[key]`, "<top>@<n>", library scopes); a jump of that layer, in the sample
 * where its mark changed, to exactly the marked position is no jump.
 */
export function scrollJumps(samples) {
  const jumps = [];
  for (let i = 1; i < samples.length; i += 1) {
    const now = samples[i];
    const was = samples[i - 1];
    for (const [key, y] of Object.entries(now.scroll ?? {})) {
      const before = was.scroll?.[key];
      if (before === undefined || Math.abs(y - before) <= 40) continue;
      const mark = now.restore?.[key];
      const restored = !!mark && mark !== was.restore?.[key] && Math.abs(Number(mark.split("@")[0]) - y) <= 1;
      if (!restored) jumps.push({ t: now.t, key, from: before, to: y });
    }
  }
  return jumps;
}

/**
 * Sheet and dialog evidence: from the rAF samples of the topmost
 * sheet, when its panel first showed, whether the scrim already covered the whole panel box then,
 * and when it settled (last sample whose panel geometry or opacity still moved).
 */
export function sheetSummary(samples, opening) {
  // an opening that never showed a sheet, or a closing that started without one, measured nothing:
  // it must fail instead of passing every sheet budget unchecked
  const measured = opening ? samples.some((s) => s.sheet) : !!samples[0]?.sheet;
  const key = (s) => (s.sheet ? `${s.sheet.op}|${s.sheet.x}|${s.sheet.y}|${s.sheet.visible}|${s.sheet.scrimOp}` : "none");
  const shown = samples.filter((s) => s.sheet && s.sheet.op > 0.02 && s.sheet.visible);
  // closing: the first sample where the sheet is no longer where it rested
  const first = opening ? shown[0] : samples.find((s) => key(s) !== key(samples[0]));
  let settled = null;
  for (let i = 1; i < samples.length; i += 1) if (key(samples[i]) !== key(samples[i - 1])) settled = samples[i].t;
  return {
    firstSheetMs: first?.t ?? null,
    // a modal sheet: its scrim spans the whole panel box from the first frame the panel shows (dialogs lab, decision 2)
    scrimFullFirst: opening && shown[0]?.sheet.modal ? shown[0].sheet.scrimCover : null,
    sheetSettledMs: settled,
    measured,
  };
}

/**
 * Whole panel dips (page and sheet changes that look jerky): a frame that shows the bare
 * ground where the panel at rest shows content (a white panel, a page faded to nothing between two
 * pages, a flat skeleton, a relaid page fading in from transparent next to a sheet). The rest is the
 * frame before the click and the last frame. A frame fails when
 * - its luminance sd over the whole panel falls below 15 (white), on a busy page already below 40 %
 *   of the lower rest contrast (a plain page that rests under 15: below 40 % of it), or
 * - a quarter of its 8 x 6 cells are flat (sd <= 2) where both rest frames show content there
 *   (sd >= 8): a sheet that keeps its own contrast must not hide a blank page next to it.
 * `frames` carry `t`, `fullSd` and `cells`; the first one is the frame before the click.
 */
export const DIP = { floor: 15, share: 0.4, flatCell: 2, contentCell: 8, cellShare: 0.25 };
export function panelDips(frames) {
  if (frames.length < 2) return [];
  const first = frames[0];
  const last = frames.at(-1);
  const ref = Math.min(first.fullSd, last.fullSd);
  const floor = ref < DIP.floor ? DIP.share * ref : Math.max(DIP.floor, DIP.share * ref);
  const both = (first.cells ?? []).map((v, i) => v >= DIP.contentCell && (last.cells?.[i] ?? 0) >= DIP.contentCell);
  const blankCells = (f) => (f.cells ?? []).filter((v, i) => both[i] && v <= DIP.flatCell).length;
  const cellLimit = Math.max(1, Math.ceil(DIP.cellShare * both.length));
  return frames
    .slice(1)
    .filter((f) => f.t >= 0 && (f.fullSd < floor || (both.length > 0 && blankCells(f) >= cellLimit)))
    .map((f) => f.t);
}

/** Per frame stats the dip check reads, from luminance values `lum` (w x h, row major, any sampling step). */
export function frameStats(lum, w, h) {
  let all = 0;
  let all2 = 0;
  for (const v of lum) {
    all += v;
    all2 += v * v;
  }
  const n = lum.length || 1;
  const cells = [];
  for (let cy = 0; cy < 6; cy += 1) {
    for (let cx = 0; cx < 8; cx += 1) {
      let a = 0;
      let a2 = 0;
      let m = 0;
      for (let y = Math.floor((cy * h) / 6); y < Math.floor(((cy + 1) * h) / 6); y += 1) {
        for (let x = Math.floor((cx * w) / 8); x < Math.floor(((cx + 1) * w) / 8); x += 1) {
          const v = lum[y * w + x];
          a += v;
          a2 += v * v;
          m += 1;
        }
      }
      cells.push(m ? Math.round(Math.sqrt(Math.max(0, a2 / m - (a / m) ** 2))) : 0);
    }
  }
  return { fullSd: Math.round(Math.sqrt(Math.max(0, all2 / n - (all / n) ** 2)) * 10) / 10, cells };
}

/** Two pages at once: the weaker of the two pages' visible weights in one sample (0 = never two pages at once). */
export function ghostOf(x) {
  if (x.pre || x.outKey === null || x.outKey === undefined || x.inOp === null || x.outOp === null) return 0;
  const [neu, old] = x.inZ > x.outZ ? [x.inOp, (1 - x.inOp) * x.outOp] : [(1 - x.outOp) * x.inOp, x.outOp];
  return Math.min(neu, old);
}

/** Highest double exposure of two pages over a change; the gate allows GHOST_LIMIT. */
export const GHOST_LIMIT = 0.05;
export function ghostMax(samples) {
  return Math.round(Math.max(0, ...samples.map(ghostOf)) * 100) / 100;
}

/**
 * Double exposure the layer weights cannot see: two titles in the toolbar at once (the old and
 * the new page name cross-fading), and an old page whose rest style is visible under its fade out.
 * The fade runs on the compositor; when it ends while the main thread is busy building the new
 * page, the compositor shows the layer's rest style until the outlet hides it: the old page came
 * back over the new one (seen as 298 to 348 ms of m-page-frames-to-library). `titles` lists the
 * toolbar titles drawn above 0.05 opacity, `exposed` the leaving layers that fade to 0 without
 * resting at 0.
 */
export function doubleExposures(samples) {
  const out = [];
  for (const x of samples) {
    if (x.pre) continue;
    if ((x.titles ?? []).length > 1) out.push({ t: x.t, what: `titles ${x.titles.join(" over ")}` });
    if ((x.exposed ?? []).length) out.push({ t: x.t, what: `old page ${x.exposed.join(", ")} rests visible under its fade` });
  }
  return out;
}

/** Layout shift of a change: page, tab and sheet changes move nothing under the reader (CLS 0). */
export function clsOf(shifts) {
  return Math.round((shifts ?? []).reduce((a, x) => a + x.value, 0) * 10000) / 10000;
}

/**
 * Ghost double exposure on screen (jerky look: the side sheet's view transition
 * drew the whole detail page twice for 180 ms, and the layer weights read nothing). Works on the
 * captured frames, not on what the outlet says: a frame is a ghost when it shows a good part of the
 * edges only the page before had AND a good part of the edges only the page after has, at their
 * places. A slide moves edges away from both places, a fade out or in shows one set at a time.
 * Frames are small luminance grids (`shrink`), the first one before the click, the last one at rest.
 * Each set must hold at least `minShare` of the grid, else the change has nothing to double.
 */
export const GHOST_PX = { width: 96, edge: 24, weak: 0.33, minShare: 0.01, limit: 0.3 };

/** Box average of a luminance map `lum` (w x h) down to `width` columns; returns { lum, w, h }. */
export function shrink(lum, w, h, width) {
  const W = Math.min(width, w);
  const H = Math.max(1, Math.round((h * W) / w));
  const out = new Array(W * H).fill(0);
  const n = new Array(W * H).fill(0);
  for (let y = 0; y < h; y += 1) {
    const Y = Math.min(H - 1, Math.floor((y * H) / h));
    for (let x = 0; x < w; x += 1) {
      const i = Y * W + Math.min(W - 1, Math.floor((x * W) / w));
      out[i] += lum[y * w + x];
      n[i] += 1;
    }
  }
  return { lum: out.map((v, i) => Math.round(v / (n[i] || 1))), w: W, h: H };
}

/** Per frame share of the old-only and new-only edges the frame shows at their places (0 to 1). */
export function ghostScores(frames) {
  if (frames.length < 3) return [];
  const edges = (f) => {
    const e = new Float32Array(f.w * f.h);
    for (let y = 0; y < f.h - 1; y += 1) {
      for (let x = 0; x < f.w - 1; x += 1) {
        const i = y * f.w + x;
        e[i] = Math.abs(f.lum[i + 1] - f.lum[i]) + Math.abs(f.lum[i + f.w] - f.lum[i]);
      }
    }
    return e;
  };
  const first = frames[0];
  const last = frames.at(-1);
  if (first.w !== last.w || first.h !== last.h) return [];
  const eo = edges(first);
  const en = edges(last);
  const only = (a, b) => [...a.keys()].filter((i) => a[i] >= GHOST_PX.edge && b[i] < GHOST_PX.weak * a[i]);
  const oldOnly = only(eo, en);
  const newOnly = only(en, eo);
  const min = GHOST_PX.minShare * eo.length;
  if (oldOnly.length < min || newOnly.length < min) return [];
  const share = (ef, ref, set) => {
    let got = 0;
    let all = 0;
    for (const i of set) {
      got += Math.min(ef[i], ref[i]);
      all += ref[i];
    }
    return all ? Math.round((got / all) * 100) / 100 : 0;
  };
  return frames
    .slice(1, -1)
    .filter((f) => f.t >= 0 && f.w === first.w && f.h === first.h)
    .map((f) => {
      const ef = edges(f);
      return { t: f.t, old: share(ef, eo, oldOnly), neu: share(ef, en, newOnly) };
    });
}

/** Frames that show the page before and the page after at once (both shares at or above the limit). */
export function pixelGhosts(frames) {
  return ghostScores(frames)
    .filter((s) => Math.min(s.old, s.neu) >= GHOST_PX.limit)
    .map((s) => s.t);
}
