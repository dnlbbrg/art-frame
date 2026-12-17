/** The store's actions on walls and wall photos, split from store.ts (`Store.actions` spreads them in). */
import type { BackgroundEntry, CommandMap, Place, Placement } from "../api/contract";
import { wallMm } from "../views/wall/geometry";
import { shapeOf } from "./frame-specs";
import { ingestPlaces, localisePlace } from "./store-helpers";
import type { StoreState } from "./store";
import { ApiError, type Transport, type UploadOptions } from "./transport";

/** What the wall actions need from the store: its transport, its state and the two ways to change it. */
export interface WallHost {
  api(): Transport;
  state(): StoreState;
  set(patch: Partial<StoreState>): void;
  replacePlace(place: Place): void;
}

export function wallActions(host: WallHost) {
  return {
    /** An own wall photo becomes a background every wall can use (`replace`: the new photo of that own background). */
    uploadBackground: async (file: File, name: string, options?: UploadOptions & { replace?: string }): Promise<BackgroundEntry> => {
      const entry = await host.api().uploadBackground(file, name, options);
      const list = host.state().backgrounds;
      host.set({ backgrounds: list.some((b) => b.id === entry.id) ? list.map((b) => (b.id === entry.id ? entry : b)) : [...list, entry] });
      return entry;
    },
    /** Rename, crop, measure or mark the free wall of an own wall photo. */
    updateBackground: async (backgroundId: string, patch: Omit<CommandMap["artframe_studio/background/update"]["req"], "background_id">): Promise<BackgroundEntry> => {
      const { background } = await host.api().call("artframe_studio/background/update", { background_id: backgroundId, ...patch });
      host.set({ backgrounds: host.state().backgrounds.map((b) => (b.id === background.id ? background : b)) });
      return background;
    },
    /** Delete an own wall photo; answers the ids of the places that moved to the default wall. */
    deleteBackground: async (backgroundId: string): Promise<string[]> => {
      const { moved, places } = await host.api().call("artframe_studio/background/delete", { background_id: backgroundId });
      host.set({ backgrounds: host.state().backgrounds.filter((b) => b.id !== backgroundId), places: ingestPlaces(places) });
      return moved;
    },

    /** `placements` hang the first frames on the wall in the same step, so a failure leaves no empty wall behind. */
    createPlace: async (name: string, backgroundId: string, placements?: Placement[]) => {
      const place = localisePlace(await host.api().call("artframe_studio/place/create", { name, background_id: backgroundId, ...(placements ? { placements } : {}) }));
      // The live "places" event can arrive before this answer and already hold the new place.
      host.set({ places: [...host.state().places.filter((p) => p.id !== place.id), place].sort((a, b) => a.order - b.order) });
      return place;
    },
    updatePlace: async (placeId: string, patch: Omit<CommandMap["artframe_studio/place/update"]["req"], "place_id">) => {
      const place = localisePlace(await host.api().call("artframe_studio/place/update", { place_id: placeId, ...patch }));
      host.replacePlace(place);
      return place;
    },
    /** All walls in the order of `placeIds` or none: one request, so two walls never share a position. */
    reorderPlaces: async (placeIds: string[]) => {
      if (!placeIds.length) return;
      const { places } = await host.api().call("artframe_studio/place/reorder", { place_ids: placeIds });
      host.set({ places: ingestPlaces(places) });
    },
    /** The server deletes the schedules and sleep plans aimed at the wall with it; the state follows at once. */
    deletePlace: async (placeId: string) => {
      await host.api().call("artframe_studio/place/delete", { place_id: placeId });
      const { places, rotations, sleep } = host.state();
      const aims = (x: { target_type: string; target_id: string | null }): boolean => x.target_type === "place" && x.target_id === placeId;
      host.set({
        places: places.filter((p) => p.id !== placeId),
        rotations: rotations.filter((r) => !aims(r)),
        sleep: { ...sleep, plans: sleep.plans.filter((p) => !aims(p)), holds: sleep.holds.filter((h) => !aims(h)) },
      });
    },
    /**
     * Optimistic: placements are saved while the user drags; a failed save restores the previous ones. The wall's one
     * scale travels with them: `wallWidthMm` when the user set it, else the placements'. A
     * scale within half a percent of the stored one is rounding and keeps the stored one, so it never reads as a
     * width the user set.
     */
    setPlacements: async (placeId: string, placements: Placement[], wallWidthMm?: number) => {
      const state = host.state();
      const prev = state.places.find((p) => p.id === placeId);
      if (!prev) throw new ApiError("Unknown place", "not_found");
      const drawn =
        wallWidthMm ??
        wallMm(placements, (id) => {
          const info = state.frames.find((f) => f.info.device_id === id)?.info;
          return info ? shapeOf(info) : undefined;
        });
      const kept = prev.wall_width_mm;
      const wall_width_mm = drawn && kept && Math.abs(drawn / kept - 1) < 0.005 ? kept : drawn;
      host.replacePlace({ ...prev, placements, ...(wall_width_mm ? { wall_width_mm } : {}) });
      try {
        const req = { place_id: placeId, placements, ...(wall_width_mm ? { wall_width_mm: Math.round(wall_width_mm * 10) / 10 } : {}) };
        const place = localisePlace(await host.api().call("artframe_studio/place/placements", req));
        host.replacePlace(place);
        return place;
      } catch (err) {
        host.replacePlace(prev);
        throw err;
      }
    },
  };
}
