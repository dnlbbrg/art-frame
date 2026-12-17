import type { HassLike } from "../api/contract";
import type { createMockTransport } from "./mock";
import type { Transport } from "./transport";
import { createWsTransport } from "./ws";

/** The transport of a panel: Home Assistant's websocket, or in the lab build the mock when `fixture` is asked for. */
export async function openTransport(getHass: () => HassLike, fixture: string | null): Promise<{ transport: Transport; mock: ReturnType<typeof createMockTransport> | null }> {
  if (__LAB__ && fixture) {
    // The mock and its fixtures are dev tooling: only the lab build (`npm run build:lab`) contains them.
    const [{ createMockTransport }, { FIXTURE_NAMES }] = await Promise.all([import("./mock"), import("./fixtures")]);
    const mock = createMockTransport({ fixture: FIXTURE_NAMES.includes(fixture) ? fixture : "default" });
    return { transport: mock, mock };
  }
  return { transport: createWsTransport(getHass), mock: null };
}
