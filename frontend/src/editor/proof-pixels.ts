/**
 * Bildstudio proof pixels: the Spectra 6 palette, the area average that shows the dithered proof at screen size
 * and the dither itself.
 */

/** Approximate Spectra 6 inks, the same palette the server quantizes to. */
export const SPECTRA6: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [255, 255, 255],
  [178, 19, 24],
  [239, 222, 68],
  [5, 64, 158],
  [35, 106, 66],
];

/**
 * Exact area average (box filter, fractional edges) of an RGBA buffer down to w x h. The proof is dithered at frame
 * resolution but shown smaller; the eye blends the dots on the panel, so the screen must average them too (canvas
 * drawImage smoothing is bilinear and still aliases beyond 2x, nearest-neighbour keeps one dot in N).
 */
export function boxDownsample(src: Uint8Array | Uint8ClampedArray, W: number, H: number, w: number, h: number): Uint8ClampedArray {
  const spans = (n: number, m: number): { a: number; b: number; wt: Float32Array }[] =>
    Array.from({ length: m }, (_, i) => {
      const lo = (i * n) / m;
      const hi = ((i + 1) * n) / m;
      const a = Math.floor(lo);
      const b = Math.min(n, Math.ceil(hi));
      const wt = new Float32Array(b - a);
      for (let j = a; j < b; j += 1) wt[j - a] = (Math.min(hi, j + 1) - Math.max(lo, j)) / (hi - lo);
      return { a, b, wt };
    });
  const xs = spans(W, w);
  const ys = spans(H, h);
  const tmp = new Float32Array(w * H * 3);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const { a, b, wt } = xs[x]!;
      let r = 0;
      let g = 0;
      let bl = 0;
      for (let j = a; j < b; j += 1) {
        const k = (y * W + j) * 4;
        const f = wt[j - a]!;
        r += src[k]! * f;
        g += src[k + 1]! * f;
        bl += src[k + 2]! * f;
      }
      const o = (y * w + x) * 3;
      tmp[o] = r;
      tmp[o + 1] = g;
      tmp[o + 2] = bl;
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const { a, b, wt } = ys[y]!;
    for (let x = 0; x < w; x += 1) {
      let r = 0;
      let g = 0;
      let bl = 0;
      for (let j = a; j < b; j += 1) {
        const k = (j * w + x) * 3;
        const f = wt[j - a]!;
        r += tmp[k]! * f;
        g += tmp[k + 1]! * f;
        bl += tmp[k + 2]! * f;
      }
      const o = (y * w + x) * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = bl;
      out[o + 3] = 255;
    }
  }
  return out;
}

/** Floyd-Steinberg onto the six inks, left to right like Pillow's quantizer. */
export function dither(px: Uint8Array | Uint8ClampedArray, W: number, H: number): Uint8ClampedArray {
  const n = W * H;
  const e = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    e[i * 3] = px[i * 4]!;
    e[i * 3 + 1] = px[i * 4 + 1]!;
    e[i * 3 + 2] = px[i * 4 + 2]!;
  }
  const out = new Uint8ClampedArray(n * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      const j = i * 3;
      const r = e[j]!;
      const g = e[j + 1]!;
      const b = e[j + 2]!;
      let best = 0;
      let bd = 1e12;
      for (let k = 0; k < 6; k += 1) {
        const p = SPECTRA6[k]!;
        const dr = r - p[0];
        const dg = g - p[1];
        const db = b - p[2];
        const dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (dd < bd) {
          bd = dd;
          best = k;
        }
      }
      const p = SPECTRA6[best]!;
      const er = r - p[0];
      const eg = g - p[1];
      const eb = b - p[2];
      out[i * 4] = p[0];
      out[i * 4 + 1] = p[1];
      out[i * 4 + 2] = p[2];
      out[i * 4 + 3] = 255;
      if (x + 1 < W) {
        e[j + 3]! += (er * 7) / 16;
        e[j + 4]! += (eg * 7) / 16;
        e[j + 5]! += (eb * 7) / 16;
      }
      if (y + 1 < H) {
        const k = j + W * 3;
        if (x > 0) {
          e[k - 3]! += (er * 3) / 16;
          e[k - 2]! += (eg * 3) / 16;
          e[k - 1]! += (eb * 3) / 16;
        }
        e[k]! += (er * 5) / 16;
        e[k + 1]! += (eg * 5) / 16;
        e[k + 2]! += (eb * 5) / 16;
        if (x + 1 < W) {
          e[k + 3]! += er / 16;
          e[k + 4]! += eg / 16;
          e[k + 5]! += eb / 16;
        }
      }
    }
  }
  return out;
}
