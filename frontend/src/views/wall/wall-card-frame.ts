import { html, type TemplateResult } from "lit";
import type { FrameEntry } from "../../api/contract";
import { arrivalFor, orientationFor } from "../../data/delivery";
import { frameLook, geometryOf, homeLongest, slotScale } from "../../data/frame-specs";
import type { Store } from "../../data/store";
import { SIZE } from "../../styles/sizes";
import "../../components/af-frame";

/** The small frame on a card of the list under the wall: the frame's own look with its current picture. */
export function cardFrame(f: FrameEntry, store: Store, selected: boolean): TemplateResult {
  const delivery = store.activeDelivery(f.info.device_id);
  const online = f.status?.online;
  const imageState = !f.status ? "loading" : online === false ? "offline" : f.current_url ? "idle" : "empty";
  return html`<af-frame
    shadow
    ?selected=${selected}
    orientation=${orientationFor(f.info.mounting)}
    .scale=${slotScale(frameLook(f.info), SIZE.frameMini, homeLongest(store.state.frames))}
    gen=${frameLook(f.info).gen}
    size=${frameLook(f.info).size}
    color=${frameLook(f.info).color}
    src=${f.current_url ?? ""}
    avg-color=${f.avg_color ?? ""}
    alt=${f.current_title ?? ""}
    .mat=${f.info.mat_percent}
    state=${imageState}
    hairline=${delivery ? "var(--af-text-2)" : ""}
    .arrival=${arrivalFor(store.lastDelivery(f.info.device_id), f.confirm_stats, Date.now())}
  ></af-frame>`;
}

/**
 * The height of the tallest frame the row draws, in px: the box every card stands its frame on. Taken from the drawn
 * frames, not from a portrait frame at the card's width, so no row keeps more room above its frames than they need.
 */
export function cardRowHeight(frames: readonly FrameEntry[], store: Store): number {
  const longest = homeLongest(store.state.frames);
  return Math.ceil(Math.max(0, ...frames.map((f) => geometryOf(frameLook(f.info)).h * slotScale(frameLook(f.info), SIZE.frameMini, longest))));
}
