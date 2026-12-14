// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import "../src/components/af-help";

const mount = (html: string): HTMLElement => {
  const box = document.createElement("div");
  box.innerHTML = html;
  document.body.append(box);
  return box;
};

describe("af-help glue", () => {
  it("glues the icon to the last word before it", () => {
    const box = mount("Akkustand <af-help topic='help.battery'></af-help>");
    expect(box.firstChild!.textContent).toBe("Akkustand ");
    box.remove();
  });

  it("leaves markup indentation between two elements alone, so a grid or flex box gets no extra item", () => {
    const box = mount("<span>Titel</span>\n        <af-help topic='help.editor'></af-help>");
    expect(box.childNodes[1]!.textContent).toBe("\n        ");
    box.remove();
  });

  it("glues a template's own space after a bound text, as af-notice renders it", () => {
    const box = mount("<!--?lit$1$-->Ein Satz.<!---->  <af-help topic='help.frame.offline'></af-help>");
    expect(box.childNodes[3]!.textContent).toBe("\u00a0");
    box.remove();
  });

  it("leaves a bare space between two elements alone", () => {
    const box = mount("<span class='k'>Zoom</span> <af-help topic='help.editor.tone'></af-help>");
    expect(box.childNodes[1]!.textContent).toBe(" ");
    box.remove();
  });
});
