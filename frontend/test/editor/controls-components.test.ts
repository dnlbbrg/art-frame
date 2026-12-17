// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLanguage } from "../../src/i18n";
import { studioMarkup, toolGlyph } from "../../src/editor/engine";
import { focusIn, modeSegmented, Popups, setPressed, type Env } from "../../src/editor/controls";
import type { AfSendButton } from "../../src/components/af-send-button";
import type { AfButton } from "../../src/components/af-button";
import type { AfIconButton } from "../../src/components/af-icon-button";
import type { AfSegmented } from "../../src/components/af-segmented";
import { readFlatCss } from "../support/css-text";

const css = readFlatCss(join(__dirname, "../../src/editor"), "studio.css");
const tick = async (): Promise<void> => {
  await new Promise((r) => setTimeout(r, 0));
};

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** The editor root lives in a shadow root, like in the panel. */
function mountEnv(): { env: Env; app: HTMLElement; popups: Popups } {
  const host = document.createElement("div");
  document.body.append(host);
  const root = host.attachShadow({ mode: "open" });
  const app = document.createElement("div");
  app.id = "app";
  app.innerHTML = '<div id="toasts"></div>';
  root.append(app);
  const env = { app, root, reduced: () => true, tween: () => ({}), tick: () => {}, box: () => new DOMRect(0, 0, 800, 600) } as unknown as Env;
  return { env, app, popups: new Popups(env) };
}

describe("editor markup", () => {
  it("draws every editor action as a shared component ", () => {
    setLanguage("de");
    document.body.innerHTML = studioMarkup();
    for (const id of ["btnSave", "btnPick", "btnSaveMain", "btnChoose", "btnDraftDiscard", "btnDraftRestore"]) {
      expect(document.getElementById(id)?.localName, id).toBe("af-button");
    }
    expect(document.getElementById("btnSend")?.localName).toBe("af-send-button");
    // no Fertig, no "Für" target button: the send list opens from the chevron
    expect(document.getElementById("btnDone")).toBeNull();
    expect(document.getElementById("btnTarget")).toBeNull();
    for (const id of ["btnCancel", "btnUndo", "btnRedo", "btnMore", "btnRestore"]) {
      expect(document.getElementById(id)?.localName, id).toBe("af-icon-button");
    }
    expect(document.querySelector("button.btn, button.ibtn")).toBeNull();
    expect(css).not.toMatch(/^\.btn\b|^\.ibtn\b/m);
  });
});

describe("menu rows", () => {
  it("are af-list-item rows that run on activation, never hand-built buttons", () => {
    const { app, popups } = mountEnv();
    const trigger = document.createElement("af-icon-button");
    app.append(trigger);
    let ran = 0;
    popups.menu(trigger, [{ label: "Eins", icon: "eraser", kbd: ["H"], run: () => ran++ }, "-", { label: "Zwei", run: () => {} }]);
    const rows = app.querySelectorAll(".menu af-list-item");
    expect(rows).toHaveLength(2);
    expect(app.querySelector(".menu button")).toBeNull();
    expect(rows[0]!.getAttribute("role")).toBe("menuitem");
    rows[0]!.dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
    expect(ran).toBe(1);
    expect(app.querySelector(".menu")).toBeNull();
  });
});

describe("menu keyboard", () => {
  const open = (): { rows: HTMLElement[]; menu: HTMLElement; ran: string[]; at: () => number } => {
    const { app, popups, env } = mountEnv();
    const trigger = document.createElement("af-icon-button");
    app.append(trigger);
    const ran: string[] = [];
    popups.menu(
      trigger,
      ["Eins", "Zwei", "Drei"].map((label) => ({ label, run: () => ran.push(label) })),
    );
    const menu = app.querySelector<HTMLElement>(".menu")!;
    const rows = [...menu.querySelectorAll<HTMLElement>("af-list-item")];
    return { rows, menu, ran, at: () => rows.indexOf(env.root.activeElement as HTMLElement) };
  };
  const key = (menu: HTMLElement, k: string): void => {
    menu.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, cancelable: true }));
  };
  const rendered = async (rows: HTMLElement[]): Promise<void> => {
    await Promise.all(rows.map((r) => (r as unknown as { updateComplete: Promise<unknown> }).updateComplete));
    await tick();
  };

  it("moves focus down and up over the rows and wraps", async () => {
    const { rows, menu, at } = open();
    await rendered(rows);
    expect(at()).toBe(0);
    key(menu, "ArrowDown");
    expect(at()).toBe(1);
    key(menu, "ArrowDown");
    key(menu, "ArrowDown");
    expect(at()).toBe(0);
    key(menu, "ArrowUp");
    expect(at()).toBe(2);
    key(menu, "ArrowUp");
    expect(at()).toBe(1);
  });

  it("runs the focused row when its button is pressed (Enter and Space are the button's native click)", async () => {
    const { rows, menu, ran, at } = open();
    await rendered(rows);
    key(menu, "ArrowDown");
    expect(at()).toBe(1);
    // happy-dom does not turn Enter or Space into a click, so the test presses the focused button the way the browser does
    (rows[1]!.shadowRoot!.activeElement as HTMLElement).click();
    expect(ran).toEqual(["Zwei"]);
  });
});

describe("tool glyphs", () => {
  it("draws the chosen af-icon form at the 1.5 stroke of the other 22 px glyphs, filled only while open", () => {
    expect(toolGlyph("exposure", "sun", false)).toBe('<af-icon name="exposure" size="22" stroke-width="1.5"></af-icon>');
    expect(toolGlyph("exposure", "sun", true)).toContain(' stroke-width="1.5" filled');
  });
});

describe("original, switches and the blurred mat", () => {
  it('draws Original as a quiet af-button toggle named "Original, gedrückt halten", pressed through setPressed', async () => {
    setLanguage("de");
    document.body.innerHTML = studioMarkup();
    const o = document.getElementById("btnOriginal") as AfButton;
    expect(o.localName).toBe("af-button");
    expect(o.getAttribute("variant")).toBe("quiet");
    // the visible word plus the visually hidden rest make the name; the hidden part is never display:none
    expect(o.textContent!.replace(/\s+/g, "")).toBe("Original,gedrückthalten");
    expect(o.querySelector(".vh")!.textContent).toBe(", gedrückt halten");
    await o.updateComplete;
    const inner = o.shadowRoot!.querySelector("button")!;
    expect(inner.getAttribute("aria-pressed")).toBe("false");
    setPressed(o, true);
    await o.updateComplete;
    expect(inner.getAttribute("aria-pressed")).toBe("true");
    setPressed(o, false);
    await o.updateComplete;
    expect(inner.getAttribute("aria-pressed")).toBe("false");
    expect(css).not.toMatch(/\.vbtn/);
  });

  it("builds the head switches and the shortcut switch from af-switch, never a role=switch button", () => {
    const src = readFileSync(join(__dirname, "../../src/editor/engine.ts"), "utf8");
    expect(src).toMatch(/createElement\("af-switch"\)/);
    expect(src).not.toMatch(/role="switch"|setAttribute\("role", "switch"\)/);
    expect(css).not.toMatch(/^\.c-switch\[aria-checked|\.switch\[aria-checked/m);
  });

  it("lays icon and word of a component label out as a block flex, so the label span adds no baseline offset", () => {
    expect(css).toMatch(/^\.bl \{ display: flex; align-items: center;/m);
  });

  it("moves focus into the shadow root of a component host: restore button and the axis choice", () => {
    const src = readFileSync(join(__dirname, "../../src/editor/engine.ts"), "utf8");
    expect(src).toMatch(/focusIn\(\$\("#btnRestore"\)\)/);
    expect(src).not.toMatch(/\$\("#btnRestore"\)\.focus\(/);
    expect(src).toMatch(/\("#axisSeg"\) as SegEl\)\.focusOption\?\.\(v\)/);
    expect(src).not.toMatch(/#axisSeg \[data-v/);
  });

  it("sets the blur radius as a number the stylesheet turns into a length", () => {
    const src = readFileSync(join(__dirname, "../../src/editor/engine.ts"), "utf8");
    expect(src).toMatch(/setProperty\("--blur"/);
    expect(src).not.toMatch(/blur\(\$\{/);
    expect(css).toMatch(/^#fitBlur \{ filter: blur\(calc\(var\(--blur, 0\) \* var\(--af-line-w\)\)\); \}/m);
  });
});

describe("undo and redo", () => {
  it("stay focusable while empty, and name and tooltip say what they would do", async () => {
    document.body.innerHTML = studioMarkup();
    const u = document.getElementById("btnUndo") as AfIconButton;
    await u.updateComplete;
    const inner = u.shadowRoot!.querySelector("button")!;
    expect(inner.hasAttribute("disabled")).toBe(false);
    expect(inner.getAttribute("aria-disabled")).toBe("true");
    expect(inner.getAttribute("aria-label")).toBe("Nichts rückgängig zu machen");
    u.setAttribute("label", "Rückgängig: Zuschnitt (⌘ Z)");
    u.removeAttribute("disabled");
    await u.updateComplete;
    expect(u.shadowRoot!.querySelector("af-tooltip")!.getAttribute("text")).toBe("Rückgängig: Zuschnitt (⌘ Z)");
    expect(u.shadowRoot!.querySelector("button")!.getAttribute("aria-label")).toBe("Rückgängig: Zuschnitt (⌘ Z)");
  });
});

describe("send button", () => {
  it("is the split af-send-button: ticked frames in, send and pick out, busy through the property", async () => {
    document.body.innerHTML = studioMarkup();
    const b = document.getElementById("btnSend") as AfSendButton;
    b.targets = [{ id: "AA0000000001", name: "Büro links", orientation: "portrait" }];
    await b.updateComplete;
    const onSend = vi.fn();
    b.addEventListener("af-send", onSend);
    b.shadowRoot!.querySelector<HTMLButtonElement>("button.main")!.click();
    expect(onSend).toHaveBeenCalledOnce();
    b.busy = true;
    await b.updateComplete;
    b.shadowRoot!.querySelector<HTMLButtonElement>("button.main")!.click();
    expect(onSend).toHaveBeenCalledOnce();
  });
});

describe("toggles", () => {
  it("are af-button toggles: no native .tgl or .vbtn button and no pressed fill of the editor's own", () => {
    const src = readFileSync(join(__dirname, "../../src/editor/engine.ts"), "utf8");
    expect(src).toMatch(/toggleAttribute\("toggle", true\)/);
    expect(src).not.toMatch(/class="tgl"|class="vbtn|"tgl"/);
    expect(css).not.toMatch(/\.tgl\b|\.vbtn\b/);
  });

  it("colour tiles are af-thumb radios and the send list rows are checkable af-list-items", () => {
    const src = readFileSync(join(__dirname, "../../src/editor/engine.ts"), "utf8");
    expect(src).toMatch(/<af-thumb radio class="swatch"/);
    expect(src).toMatch(/<af-list-item class="tp-row"[^>]*checkable/);
    expect(src).not.toMatch(/class="swatch" role="radio"|class="tp-pick|tp-send/);
    expect(css).not.toMatch(/\.swatch\[aria-checked|\.tp-pick|\.tp-send/);
  });
});

describe("dialog with shared buttons", () => {
  it("is the shared af-dialog with its actions in the footer and the marked one focused", async () => {
    const { app, popups, env } = mountEnv();
    const dlg = popups.dialog({
      title: "Verwerfen?",
      body: "Die Änderungen gehen verloren.",
      actions: [
        { label: "Abbrechen", kind: "quiet" },
        { label: "Verwerfen", kind: "danger", focus: true },
      ],
    });
    expect(dlg.localName).toBe("af-dialog");
    expect(dlg.parentElement).toBe(app);
    expect(dlg.heading).toBe("Verwerfen?");
    expect(dlg.open).toBe(true);
    const [a, b] = [...dlg.querySelectorAll<AfButton>('af-button[slot="footer"]')];
    await Promise.all([dlg.updateComplete, a!.updateComplete, b!.updateComplete]);
    await tick();
    expect(a!.getAttribute("variant")).toBe("quiet");
    expect(b!.shadowRoot!.querySelector("button")).toBeTruthy();
    expect(b!.hasAttribute("autofocus")).toBe(true);
    expect(env.root.activeElement).toBe(b);
    // an answer closes the dialog and takes it out
    popups.closeDialog(true);
    expect(env.root.querySelector("af-dialog")).toBeNull();
  });

  it("closes through the dialog's own close event and tells the caller it was dismissed", () => {
    const { popups, env } = mountEnv();
    const onClose = vi.fn();
    const dlg = popups.dialog({ title: "Frage", actions: [], onClose });
    dlg.dispatchEvent(new CustomEvent("af-close", { bubbles: true, composed: true }));
    expect(env.root.querySelector("af-dialog")).toBeNull();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("focusIn reaches the inner button of a component host", async () => {
    const b = document.createElement("af-button") as AfButton;
    document.body.append(b);
    await b.updateComplete;
    focusIn(b);
    expect(b.shadowRoot!.activeElement).toBe(b.shadowRoot!.querySelector("button"));
  });
});

describe("console segmented choices", () => {
  it("renders af-segmented, reports the choice and follows sync", async () => {
    let v = "cover";
    const host = document.createElement("div");
    document.body.append(host);
    const el = modeSegmented(
      host,
      [
        { v: "cover", label: "Füllen" },
        { v: "contain", label: "Einpassen" },
      ],
      () => v,
      (x) => (v = x),
      "Anpassung",
    );
    const seg = host.querySelector("af-segmented") as AfSegmented;
    await seg.updateComplete;
    const btns = [...seg.shadowRoot!.querySelectorAll<HTMLButtonElement>('button[role="radio"]')];
    expect(btns.map((x) => x.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    btns[1]!.click();
    expect(v).toBe("contain");
    v = "cover";
    el.sync!();
    await seg.updateComplete;
    expect(seg.value).toBe("cover");
    el.focusOption!("contain");
    await tick();
    expect(seg.shadowRoot!.activeElement).toBe(seg.shadowRoot!.querySelectorAll("button")[1]);
  });
});

describe("narrow size", () => {
  it("hides the words of icon only buttons visually and keeps them in the name", () => {
    expect(css).toMatch(/\.c-abtn\.ioa \.lbl, #app\[data-size="narrow"\] \.c-abtn\.io \.lbl \{ position: absolute;/);
    expect(css).not.toMatch(/\.c-abtn[^{]*\.lbl \{ display: none/);
  });
});
