/**
 * Icons of the Bildstudio console as SVG markup (Lucide, the panel's icon family). The console builds
 * parts of its DOM imperatively, so it needs markup. A name the shared `af-icon` set has becomes an `af-icon` element;
 * the rest are drawn here until `af-icon` grows them.
 */
import { hasIcon } from "../components/af-icon";
import {
  Aperture,
  Blend,
  Columns2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Droplet,
  Ellipsis,
  Eye,
  Frame,
  Fullscreen,
  Grid3x3,
  Image,
  Info,
  Moon,
  Move,
  MoveHorizontal,
  MoveVertical,
  PaintBucket,
  Palette,
  PanelsTopLeft,
  Proportions,
  Ratio,
  RectangleHorizontal,
  RectangleVertical,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scan,
  ScanLine,
  Shrink,
  Sparkles,
  Sun,
  Thermometer,
  Undo2,
  X,
  WandSparkles,
  ZoomIn,
} from "lucide";

type IconNode = [tag: string, attrs: Record<string, string | number | undefined>][];

const NODES: Record<string, IconNode> = {
  aperture: Aperture,
  blend: Blend,
  "columns-2": Columns2,
  fullscreen: Fullscreen,
  image: Image,
  palette: Palette,
  proportions: Proportions,
  scan: Scan,
  x: X,
  "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  contrast: Contrast,
  droplet: Droplet,
  ellipsis: Ellipsis,
  eye: Eye,
  frame: Frame,
  "grid-3x3": Grid3x3,
  info: Info,
  moon: Moon,
  move: Move,
  "move-horizontal": MoveHorizontal,
  "move-vertical": MoveVertical,
  "paint-bucket": PaintBucket,
  "panels-top-left": PanelsTopLeft,
  ratio: Ratio,
  "rectangle-horizontal": RectangleHorizontal,
  "rectangle-vertical": RectangleVertical,
  "redo-2": Redo2,
  "rotate-ccw": RotateCcw,
  "rotate-cw": RotateCw,
  ruler: Ruler,
  "scan-line": ScanLine,
  shrink: Shrink,
  sparkles: Sparkles,
  sun: Sun,
  thermometer: Thermometer,
  "undo-2": Undo2,
  "wand-sparkles": WandSparkles,
  "zoom-in": ZoomIn,
  "chevrons-lr": [
    ["path", { d: "M9 6l-4 6 4 6" }],
    ["path", { d: "M15 6l4 6-4 6" }],
  ],
} as Record<string, IconNode>;

const cache = new Map<string, string>();

/** Inner SVG markup of an icon (static geometry from the lucide package, never user input). */
export function iconPaths(name: string): string {
  let out = cache.get(name);
  if (out === undefined) {
    const node = NODES[name] ?? [];
    out = node
      .map(
        ([tag, attrs]) =>
          `<${tag} ${Object.entries(attrs)
            .map(([k, v]) => `${k}="${String(v)}"`)
            .join(" ")}/>`,
      )
      .join("");
    cache.set(name, out);
  }
  return out;
}

/** A complete inline icon, 20 px by default; `s16` and `s22` select the other sizes. */
export function icon(name: string, cls = ""): string {
  /* the 22 px tool glyphs draw a finer 1.5 stroke, set through af-icon's own stroke-width property */
  if (hasIcon(name)) return `<af-icon class="i ${cls}" name="${name}"${cls.split(" ").includes("s22") ? ' stroke-width="1.5"' : ""} data-icon="${name}"></af-icon>`;
  return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-icon="${name}">${iconPaths(name)}</svg>`;
}
