/**
 * Library tile send fixtures: the default library with exactly one frame that takes pictures
 * (the tile says "An … senden" and sends at once) and with none (no send action on the tile). The default fixture
 * is the case with several frames.
 */
import type { MockData } from "../fixtures";

export const tileSendOne = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, frames: data.bootstrap.frames.slice(0, 1) } };
};

export const tileSendNone = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f) => ({ ...f, info: { ...f.info, capabilities: { ...f.info.capabilities, upload: "unsupported" as const } } }));
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};
