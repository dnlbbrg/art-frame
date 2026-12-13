/**
 * Bildstudio renderer: one WebGL pass for geometry and tone, the Spectra 6 proof
 * and the photo analysis behind the helpers.
 */
import { A, clamp, type Affine, type Rect, type Vec } from "./geometry";
import type { Levels } from "./recipe";

const VS = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";
/* shortcut: sharpening is a 4-neighbour unsharp mask before the LUT, the server uses Pillow's
   UnsharpMask (radius 1.2) after it; upgrade to a separable Gaussian pass when parity tests demand it. */
const FS = `precision highp float;
uniform sampler2D uTex;
uniform sampler2D uLut;
uniform mat3 uF2M;
uniform mat3 uM2P;
uniform vec4 uK;
uniform vec2 uOc;
uniform mat3 uO2U;
uniform vec4 uRect;
uniform float uOutA, uInA, uToneOn, uSat, uSharp;
uniform vec2 uTexel;

vec2 toUV(vec2 m){
  vec2 p = (uM2P * vec3(m, 1.)).xy;
  if (uK.w > .5) {
    vec2 u = (p - uOc) / uK.z;
    float d = 1. - uK.x * u.x - uK.y * u.y;
    p = uOc + u / d * uK.z;
  }
  return (uO2U * vec3(p, 1.)).xy;
}
float lut(float v, int ch){
  vec4 t = texture2D(uLut, vec2((floor(v * 255. + .5) + .5) / 256., .5));
  return ch == 0 ? t.r : ch == 1 ? t.g : t.b;
}
void main(){
  vec2 m = (uF2M * vec3(gl_FragCoord.xy, 1.)).xy;
  vec2 uv = toUV(m);
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) { gl_FragColor = vec4(0.); return; }
  bool inside = m.x >= uRect.x && m.y >= uRect.y && m.x <= uRect.x + uRect.z && m.y <= uRect.y + uRect.w;
  float a = inside ? uInA : uOutA;
  if (a <= 0.) { gl_FragColor = vec4(0.); return; }
  vec3 c = texture2D(uTex, uv).rgb;
  if (uToneOn > .5) {
    if (uSharp > 0.) {
      vec3 b = (texture2D(uTex, uv + vec2(uTexel.x, 0.)).rgb + texture2D(uTex, uv - vec2(uTexel.x, 0.)).rgb
              + texture2D(uTex, uv + vec2(0., uTexel.y)).rgb + texture2D(uTex, uv - vec2(0., uTexel.y)).rgb) * .25;
      c = clamp(c + (c - b) * uSharp * 1.6, 0., 1.);
    }
    c = vec3(lut(c.r, 0), lut(c.g, 1), lut(c.b, 2));
    float L = dot(c, vec3(.299, .587, .114));
    c = clamp(vec3(L) + (c - vec3(L)) * uSat, 0., 1.);
  }
  gl_FragColor = vec4(c * a, a);
}`;

const UNIFORMS = ["uTex", "uLut", "uF2M", "uM2P", "uK", "uOc", "uO2U", "uRect", "uOutA", "uInA", "uToneOn", "uSat", "uSharp", "uTexel"] as const;

/** Everything one draw needs; the matrices come from the engine (geometry of the drawn state). */
export interface DrawParams {
  f2m: Affine;
  m2p: Affine;
  o2u: Affine;
  k: [number, number, number, number];
  oc: Vec;
  rect: Rect;
  outA: number;
  inA: number;
  toneOn: boolean;
  texel: Vec;
}

export class Renderer {
  readonly gl: WebGLRenderingContext | null;
  private readonly isGL2: boolean;
  private loc = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  private tex: WebGLTexture | null = null;
  private lutTex: WebGLTexture | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private fboTex: WebGLTexture | null = null;
  private fboSize: Vec = [0, 0];
  private sat = 1;
  private sharp = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const opts = { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true, antialias: false };
    const gl2 = canvas.getContext("webgl2", opts) as WebGL2RenderingContext | null;
    this.isGL2 = !!gl2;
    this.gl = gl2 ?? (canvas.getContext("webgl", opts) as WebGLRenderingContext | null);
    if (this.gl) this.init(this.gl);
  }

  private init(gl: WebGLRenderingContext): void {
    const sh = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const lp = gl.getAttribLocation(p, "p");
    gl.enableVertexAttribArray(lp);
    gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    for (const n of UNIFORMS) this.loc[n] = gl.getUniformLocation(p, n);
    this.lutTex = gl.createTexture();
  }

  get ready(): boolean {
    return !!this.gl && !!this.tex;
  }

  upload(img: TexImageSource): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.tex) gl.deleteTexture(this.tex);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (this.isGL2) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.tex = t;
  }

  /** The tone of the next draws: LUT (768 entries), saturation factor and sharpening (0..1). */
  setTone(lut: Uint8Array, saturation: number, sharpness: number): void {
    const gl = this.gl;
    if (!gl) return;
    const px = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i += 1) {
      px[i * 4] = lut[i]!;
      px[i * 4 + 1] = lut[256 + i]!;
      px[i * 4 + 2] = lut[512 + i]!;
      px[i * 4 + 3] = 255;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    this.sat = saturation;
    this.sharp = sharpness;
  }

  private set(d: DrawParams): void {
    const gl = this.gl!;
    const L = this.loc;
    gl.uniformMatrix3fv(L.uF2M, false, A.mat3(d.f2m));
    gl.uniformMatrix3fv(L.uM2P, false, A.mat3(d.m2p));
    gl.uniformMatrix3fv(L.uO2U, false, A.mat3(d.o2u));
    gl.uniform4f(L.uK, ...d.k);
    gl.uniform2f(L.uOc, ...d.oc);
    gl.uniform4f(L.uRect, d.rect.x, d.rect.y, d.rect.w, d.rect.h);
    gl.uniform1f(L.uOutA, d.outA);
    gl.uniform1f(L.uInA, d.inA);
    gl.uniform1f(L.uToneOn, d.toneOn ? 1 : 0);
    gl.uniform1f(L.uSat, this.sat);
    gl.uniform1f(L.uSharp, this.sharp);
    gl.uniform2f(L.uTexel, ...d.texel);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.uniform1i(L.uLut, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(L.uTex, 0);
  }

  /** Draw to the screen canvas (css px W x H at the device pixel ratio). */
  drawScreen(d: DrawParams, cssW: number, cssH: number, dpr: number): void {
    const gl = this.gl;
    if (!gl || !this.tex) return;
    const cv = this.canvas;
    const W = Math.round(cssW * dpr);
    const H = Math.round(cssH * dpr);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
      cv.style.width = `${cssW}px`;
      cv.style.height = `${cssH}px`;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.set(d);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Render into an offscreen buffer and return the pixels (rows bottom to top, RGBA). */
  renderPixels(d: DrawParams, FW: number, FH: number): Uint8Array | null {
    const gl = this.gl;
    if (!gl || !this.tex) return null;
    if (!this.fbo) this.fbo = gl.createFramebuffer();
    if (this.fboSize[0] !== FW || this.fboSize[1] !== FH) {
      if (this.fboTex) gl.deleteTexture(this.fboTex);
      this.fboTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FW, FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0);
      this.fboSize = [FW, FH];
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.set(d);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const px = new Uint8Array(FW * FH * 4);
    gl.readPixels(0, 0, FW, FH, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return px;
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    for (const t of [this.tex, this.lutTex, this.fboTex]) if (t) gl.deleteTexture(t);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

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

/** Luminance of the photo at most `maxSide` px on its long edge. */
function sampleLum(img: CanvasImageSource, w: number, h: number, maxSide: number): { L: Float32Array; W: number; H: number } {
  const k = Math.min(1, maxSide / Math.max(w, h));
  const W = Math.max(1, Math.round(w * k));
  const H = Math.max(1, Math.round(h * k));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1) L[i] = (0.2126 * d[i * 4]! + 0.7152 * d[i * 4 + 1]! + 0.0722 * d[i * 4 + 2]!) / 255;
  return { L, W, H };
}

/** Black point, white point and the gamma that brings the median to 0.46. `full` means already balanced. */
export function analyseLevels(img: CanvasImageSource, w: number, h: number): Levels & { full: boolean } {
  const { L } = sampleLum(img, w, h, 256);
  const a = Float32Array.from(L).sort();
  const q = (p: number): number => a[Math.min(a.length - 1, Math.floor(p * a.length))]!;
  const b = q(0.005);
  const wp = q(0.995);
  const med = q(0.5);
  const full = b <= 0.02 && wp >= 0.98 && med >= 0.4 && med <= 0.52;
  const m = clamp((med - b) / Math.max(0.05, wp - b), 0.05, 0.95);
  const gamma = clamp(Math.log(0.46) / Math.log(m), 1 / 1.6, 1 / 0.6);
  return { black: clamp(b, 0, 0.3), white: clamp(wp, 0.7, 1), gamma, full };
}

/** Dominant tilt of straight edges in degrees (Sobel histogram). */
export function analyseTilt(img: CanvasImageSource, w: number, h: number): { found: boolean; angle: number } {
  const { L, W, H } = sampleLum(img, w, h, 512);
  const mags: number[] = [];
  const angs: number[] = [];
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x;
      const gx = L[i - W + 1]! + 2 * L[i + 1]! + L[i + W + 1]! - (L[i - W - 1]! + 2 * L[i - 1]! + L[i + W - 1]!);
      const gy = L[i + W - 1]! + 2 * L[i + W]! + L[i + W + 1]! - (L[i - W - 1]! + 2 * L[i - W]! + L[i - W + 1]!);
      const m = Math.hypot(gx, gy);
      if (m < 0.05) continue;
      let ang = (Math.atan2(gy, gx) * 180) / Math.PI + 90;
      ang = ((ang % 90) + 90) % 90;
      if (ang > 45) ang -= 90;
      if (Math.abs(ang) <= 30) {
        mags.push(m);
        angs.push(ang);
      }
    }
  }
  if (mags.length <= 200) return { found: false, angle: 0 };
  const sorted = Float32Array.from(mags).sort();
  const thr = sorted[Math.floor(sorted.length * 0.9)]!;
  const bins = new Float32Array(601);
  let mass = 0;
  for (let i = 0; i < mags.length; i += 1) {
    if (mags[i]! < thr) continue;
    bins[Math.round((angs[i]! + 30) * 10)]! += mags[i]!;
    mass += mags[i]!;
  }
  const sm = new Float32Array(601);
  for (let i = 0; i < 601; i += 1) {
    let s = 0;
    let ws = 0;
    for (let k = -25; k <= 25; k += 1) {
      const j = i + k;
      if (j < 0 || j > 600) continue;
      const wgt = Math.exp(-(k * k) / 200);
      s += bins[j]! * wgt;
      ws += wgt;
    }
    sm[i] = s / ws;
  }
  let pk = 0;
  for (let i = 1; i < 601; i += 1) if (sm[i]! > sm[pk]!) pk = i;
  let win = 0;
  for (let k = -10; k <= 10; k += 1) if (pk + k >= 0 && pk + k <= 600) win += bins[pk + k]!;
  const med = Float32Array.from(sm).sort()[300]!;
  const peak = pk / 10 - 30;
  return win >= 0.08 * mass && sm[pk]! >= 2 * med ? { found: true, angle: Math.round(-peak * 10) / 10 } : { found: false, angle: 0 };
}
