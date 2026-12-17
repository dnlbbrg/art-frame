// @vitest-environment happy-dom
/**
 * A count of one reads in the singular in both languages ("1 weitere Fassung", "1 request"), a count of zero or many in the
 * plural. These sentences once used one text for every count and said "1 more versions".
 */
import { afterEach, describe, expect, it } from "vitest";
import { setLanguage, t } from "../src/i18n";
import "../src/views/frames/battery-chart-strings";
import "../src/views/frames/strings";
import "../src/views/frames/shows-strings";
import "../src/views/library/tidy-strings";
import "../src/views/onboarding/strings";
import "../src/views/schedules/strings";

const NB = "\u00a0";

afterEach(() => setLanguage("de", "24"));

const CASES: [key: string, params: Record<string, string | number>, de: [string, string, string], en: [string, string, string]][] = [
  [
    "tidy.group.label",
    { keeper: "Foto" },
    ["„Foto“ und 0 weitere Fassungen", "„Foto“ und 1 weitere Fassung", "„Foto“ und 3 weitere Fassungen"],
    ["“Foto” and 0 more versions", "“Foto” and 1 more version", "“Foto” and 3 more versions"],
  ],
  [
    "sched.sleep.totalAway",
    { date: "28. Dezember" },
    [
      "Bis 28. Dezember lässt die Abwesenheit 0 geplante Wechsel aus.",
      "Bis 28. Dezember lässt die Abwesenheit 1 geplanten Wechsel aus.",
      "Bis 28. Dezember lässt die Abwesenheit 3 geplante Wechsel aus.",
    ],
    ["Until 28. Dezember, being away skips 0 planned changes.", "Until 28. Dezember, being away skips 1 planned change.", "Until 28. Dezember, being away skips 3 planned changes."],
  ],
  [
    "sched.sleep.totalHoldSince",
    { time: "7:00" },
    ["Seit 7:00 hat der Ruhemodus 0 geplante Wechsel ausgelassen.", "Seit 7:00 hat der Ruhemodus 1 geplanten Wechsel ausgelassen.", "Seit 7:00 hat der Ruhemodus 3 geplante Wechsel ausgelassen."],
    ["Since 7:00, sleep has skipped 0 planned changes.", "Since 7:00, sleep has skipped 1 planned change.", "Since 7:00, sleep has skipped 3 planned changes."],
  ],
  [
    "sched.sleep.total",
    { skipped: 1 },
    [
      "Die Ruhezeiten lassen 1 von 0 geplanten Wechseln pro Woche aus.",
      "Die Ruhezeiten lassen den einen geplanten Wechsel pro Woche aus.",
      "Die Ruhezeiten lassen 1 von 3 geplanten Wechseln pro Woche aus.",
    ],
    ["Sleep times skip 1 of 0 planned changes a week.", "Sleep times skip the one planned change a week.", "Sleep times skip 1 of 3 planned changes a week."],
  ],
  [
    "sched.ed.intervalMin",
    { min: 10 },
    ["Mindestens 10 Min. bei 0 Rahmen", "Mindestens 10 Min. bei 1 Rahmen", "Mindestens 10 Min. bei 3 Rahmen"],
    ["At least 10 min with 0 frames", "At least 10 min with 1 frame", "At least 10 min with 3 frames"],
  ],
  ["sched.sleep.scopePlace", { name: "Flur" }, ["Flur, 0 Rahmen", "Flur, 1 Rahmen", "Flur, 3 Rahmen"], ["Flur, 0 frames", "Flur, 1 frame", "Flur, 3 frames"]],
  [
    "sched.sleep.gapCost",
    {},
    ["Das sind 0 Wechsel pro Woche.", "Das ist 1 Wechsel pro Woche.", "Das sind 3 Wechsel pro Woche."],
    ["That is 0 changes a week.", "That is 1 change a week.", "That is 3 changes a week."],
  ],
  ["sched.sleep.awayFrameN", {}, ["0 Wechsel entfallen", "1 Wechsel entfällt", "3 Wechsel entfallen"], ["0 changes skipped", "1 change skipped", "3 changes skipped"]],
  ["frames.bat.basisRule", {}, [`Grundlage 0${NB}Tage`, `Grundlage 1${NB}Tag`, `Grundlage 3${NB}Tage`], [`Based on 0${NB}days`, `Based on 1${NB}day`, `Based on 3${NB}days`]],
  ["shows.pool", {}, ["Zusammen 0 Bilder.", "Zusammen 1 Bild.", "Zusammen 3 Bilder."], ["0 pictures together.", "1 picture together.", "3 pictures together."]],
  [
    "set.perFrame",
    {},
    ["Je Rahmen durch Diashows, etwa 0 Abrufe am Tag", "Je Rahmen durch Diashows, etwa 1 Abruf am Tag", "Je Rahmen durch Diashows, etwa 3 Abrufe am Tag"],
    ["Per frame from slideshows, about 0 requests a day", "Per frame from slideshows, about 1 request a day", "Per frame from slideshows, about 3 requests a day"],
  ],
  [
    "set.perFrame.today",
    {},
    ["Je Rahmen heute, 0 Abrufe", "Je Rahmen heute, 1 Abruf", "Je Rahmen heute, 3 Abrufe"],
    ["Per frame today, 0 requests", "Per frame today, 1 request", "Per frame today, 3 requests"],
  ],
  [
    "ob.auto.cost",
    {},
    ["Kostet etwa 0 Abrufe am Tag.", "Kostet etwa 1 Abruf am Tag.", "Kostet etwa 3 Abrufe am Tag."],
    ["Costs about 0 requests a day.", "Costs about 1 request a day.", "Costs about 3 requests a day."],
  ],
];

setLanguage("de", "24");

describe("plural forms of counted sentences", () => {
  it.each(CASES)("%s reads right for 0, 1 and 3 in German and English", (key, params, de, en) => {
    for (const [lang, expected] of [
      ["de", de],
      ["en", en],
    ] as const) {
      setLanguage(lang, "24");
      expect([0, 1, 3].map((n) => t(key, { ...params, n }))).toEqual(expected);
    }
    setLanguage("de", "24");
  });

  it("writes a poolFit sentence that needs no verb whatever the count of fitting pictures", () => {
    const p = { n: 1, fit: "1", orientation: "quer", frame: "Flur" };
    expect(t("shows.poolFit", p)).toBe("Zusammen 1 Bild, davon 1 quer wie Flur.");
    expect(t("shows.poolFit", { ...p, n: 4, fit: "3" })).toBe("Zusammen 4 Bilder, davon 3 quer wie Flur.");
    expect(t("shows.poolFit", { ...p, n: 5 })).toBe("Zusammen 5 Bilder, davon 1 quer wie Flur.");
    expect(t("shows.poolFit", { ...p, n: 5, fit: "0" })).toBe("Zusammen 5 Bilder, davon 0 quer wie Flur.");
    setLanguage("en", "24");
    expect(t("shows.poolFit", { ...p, orientation: "landscape" })).toBe("1 picture together, 1 of them landscape like Flur.");
    expect(t("shows.poolFit", { ...p, n: 5, orientation: "landscape" })).toBe("5 pictures together, 1 of them landscape like Flur.");
  });
});

describe("the sleep time that skips a change of its own", () => {
  it("names one change in the singular", () => {
    expect(t("sched.sleep.edMarginal", { n: 1 })).toBe("Diese Ruhezeit lässt 1 geplanten Wechsel pro Woche aus, den sonst keine Ruhezeit auslässt.");
    expect(t("sched.sleep.edMarginal", { n: 3 })).toBe("Diese Ruhezeit lässt 3 geplante Wechsel pro Woche aus, die sonst keine Ruhezeit auslässt.");
    setLanguage("en", "24");
    expect(t("sched.sleep.edMarginal", { n: 1 })).toBe("This sleep time skips 1 planned change a week that no other sleep time skips.");
    setLanguage("de", "24");
  });
});
