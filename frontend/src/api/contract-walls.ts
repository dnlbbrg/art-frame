/** Wall wire types (places, placements and wall photos), split from contract.ts (re-exported there). */

export interface Placement {
  device_id: string;
  x: number;
  y: number;
  width: number;
  /**
   * Legacy, ignored: the frame's own mounting decides how it is drawn on every wall. The panel writes 0; the backend still accepts 0, 90, 180 or 270.
   */
  rotation: number;
}

export interface Place {
  id: string;
  name: string;
  background_id: string;
  placements: Placement[];
  order: number;
  /** The place for frames without an area: `name` is empty and the panel shows its own default name until a rename. */
  default_name?: boolean;
  /** Millimetres of wall the photo width shows: the one scale of every frame on it. A shipped photo's width; null for an own photo until it was saved once. */
  wall_width_mm?: number | null;
  /** The user set the wall's width by hand: a shipped photo then keeps it instead of its own `width_mm`. */
  wall_width_set?: boolean;
}

export interface BackgroundEntry {
  id: string;
  name: string | Record<string, string>;
  shipped: boolean;
  url: string;
  default_slots: { x: number; y: number; width: number }[];
  /** Millimetres of wall a shipped photo shows across, estimated from its furniture; null for an own photo. */
  width_mm?: number | null;
  /**
   * Plain wall of a shipped photo where frames can hang (photo fractions, possibly overlapping): an automatic position
   * lies fully inside one of them. Empty for an own photo, which counts as free all over.
   */
  free_areas?: { x: number; y: number; w: number; h: number }[];
  /** An own photo: the uploaded photo before its crop (the crop step shows it). */
  original_url?: string;
  /** An own photo: its 3 : 2 part of the original, as fractions; null when stored before photos could be cropped. */
  crop?: BackgroundBox | null;
  /** An own photo: the line of known length on it that gives `width_mm`; null until measured. */
  measure?: BackgroundMeasure | null;
}

/** A rectangle on a photo, as fractions of its width and height. */
export interface BackgroundBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A line on the 3 : 2 photo (fractions) that is `mm` long on the wall. */
export interface BackgroundMeasure {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mm: number;
}
