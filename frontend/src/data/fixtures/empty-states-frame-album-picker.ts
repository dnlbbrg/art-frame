/**
 * Fixtures of the frame album and picker empty states. The album listing itself is answered by
 * the mock transport; these fixtures set what the panel knows about the SwitchBot app account.
 * `appauth` (signed out) and `nopictures` (empty library) live in other modules and are reused as they are.
 */
import type { MockData } from "../fixtures";

/** No SwitchBot app account is connected. */
export const noapp = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const { app_calls: _noAppCalls, ...usage } = data.bootstrap.usage;
  return { ...data, bootstrap: { ...data.bootstrap, usage, app_auth_failed: false, app_connection: "none" } };
};

/** The app account is fine, the album listing of a frame fails: the detail sets the error, the cloud did not answer. */
export const albumerror = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, app_auth_failed: false, app_connection: "ok" } };
};

/** No app account and a frame whose ten places are taken. */
export const fullnoapp = noapp;
