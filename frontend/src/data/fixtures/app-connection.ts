/** The SwitchBot app connection needs a new login: the panel offers it (bootstrap `app_connection`). */
import type { MockData } from "../fixtures";

const needsLogin = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const { app_calls: _noAppCalls, ...usage } = data.bootstrap.usage;
  return { ...data, bootstrap: { ...data.bootstrap, usage, app_auth_failed: true, app_connection: "needs_login" } };
};

export const appauth = needsLogin;
export const appNeedsLogin = needsLogin;
