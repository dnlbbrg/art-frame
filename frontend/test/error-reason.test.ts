import { afterEach, describe, expect, it } from "vitest";
import type { HassLike } from "../src/api/contract";
import { errorMessage, errorReason } from "../src/data/store";
import { ApiError } from "../src/data/transport";
import { createWsTransport, wsError } from "../src/data/ws";
import de from "../src/i18n/de.json";
import { setLanguage } from "../src/i18n";

afterEach(() => setLanguage("de"));

/** A Home Assistant websocket error as `callWS` rejects with it (HomeAssistantError with a translation key). */
const haError = (key: string, placeholders?: Record<string, string>): Record<string, unknown> => ({
  code: "home_assistant_error",
  message: `English text for ${key}`,
  translation_key: key,
  translation_domain: "artframe_studio",
  ...(placeholders ? { translation_placeholders: placeholders } : {}),
});

describe("websocket errors carry their translation (E2)", () => {
  it("wsError keeps code and message and adds key, domain and placeholders", () => {
    const err = wsError(haError("api_error", { error: "429" }));
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("home_assistant_error");
    expect(err.message).toBe("English text for api_error");
    expect(err.translation).toEqual({ key: "api_error", domain: "artframe_studio", placeholders: { error: "429" } });
  });

  it("an error without a key keeps the old shape", () => {
    const err = wsError({ code: "not_found", message: "Unknown image" });
    expect(err.translation).toBeUndefined();
    expect(errorMessage(err)).toBe("Unknown image");
  });

  it("the transport rejects with the translated ApiError", async () => {
    const hass = { callWS: () => Promise.reject(haError("image_not_found")) } as unknown as HassLike;
    const error = await createWsTransport(() => hass)
      .call("artframe_studio/library/update" as never, {} as never)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).translation?.key).toBe("image_not_found");
  });

  it("the transport's own fallbacks follow the panel language", async () => {
    setLanguage("de");
    const error = await createWsTransport(() => ({}) as HassLike)
      .call("artframe_studio/library/update" as never, {} as never)
      .catch((e: unknown) => e);
    expect((error as ApiError).message).toBe(de["transport.notReady"]);
    expect((error as ApiError).code).toBe("not_ready");
    setLanguage("en");
    expect(wsError({}).message).toBe("The request failed.");
  });
});

describe("errorReason", () => {
  it("maps a known key to the German dictionary text", () => {
    setLanguage("de");
    const err = wsError(haError("image_not_found"));
    expect(errorReason(err)).toBe(de["err.image_not_found"]);
    expect(errorReason(err)).toBe("Dieses Bild ist nicht in der Bibliothek.");
  });

  it("fills the placeholders the backend sends", () => {
    setLanguage("de");
    expect(errorReason(wsError(haError("api_error", { error: "Zeitüberschreitung" })))).toBe(de["err.api_error"].replace("{error}", "Zeitüberschreitung"));
  });

  it("falls back to the message for an unknown key and for other errors", () => {
    setLanguage("de");
    expect(errorReason(wsError(haError("no_such_key_anywhere")))).toBe("English text for no_such_key_anywhere");
    expect(errorReason(new ApiError("plain", "x"))).toBe("plain");
    expect(errorReason(new Error("boom"))).toBe("boom");
    expect(errorReason("text")).toBe("text");
  });
});
