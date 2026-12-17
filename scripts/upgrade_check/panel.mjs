// Open the panel of the new version on the upgraded data, in German, and look at every page.
//
//   node panel.mjs <base url> <folder for the shots>
//
// Local container only: the login is the fake one scripts/upgrade-check.sh creates. Prints one line "ok:" or
// "FAIL:" per claim and exits 1 when any failed. Playwright comes from frontend/node_modules.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "../../frontend/node_modules/playwright/index.mjs";

const [, , base, out] = process.argv;
const LOGIN = { username: "upgrade", password: "upgrade-check-password" };
const VIEWPORTS = [
  { tag: "1280", width: 1280, height: 800 },
  { tag: "390", width: 390, height: 844 },
];
const failures = [];

function check(condition, message) {
  console.log(`${condition ? "ok" : "FAIL"}: ${message}`);
  if (!condition) failures.push(message);
}

async function login(page) {
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page
    .locator('input[name="username"]')
    .fill(LOGIN.username, { timeout: 60000 });
  await page.locator('input[name="password"]').fill(LOGIN.password);
  await page.keyboard.press("Enter");
  await page
    .locator('input[name="username"]')
    .waitFor({ state: "detached", timeout: 60000 });
  await page.waitForTimeout(3000);
}

// What a used 0.1.7 install must still show, per page, in German (the seed names them, see seed_*.py).
const EXPECTED = {
  wall: ["Terrasse", "Living room"],
  frames: ["Office wall", "Wohnzimmer Süd", "Flur"],
  library: ["Morning", "Evening", "Hochformat", "Café am Fluss"],
  schedules: [
    "Weekday slideshow",
    "Mornings and evenings",
    "Weekend nights",
    "Whole room",
    "Pictures on the frame",
    "Late Friday",
    "Siesta",
  ],
  activity: ["Café am Fluss", "Sunrise"],
  settings: ["Abrufe heute"],
};

// The phone library is a grid of pictures without titles.
const NOT_ON_PHONE = { library: ["Café am Fluss"] };

async function showsText(page, text) {
  try {
    await page
      .getByText(text)
      .locator("visible=true")
      .first()
      .waitFor({ timeout: 20000 });
    return true;
  } catch {
    return false;
  }
}

/** The part of the page that sticks out sideways: a phone must never scroll sideways. */
const sticksOut = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const viewport of VIEWPORTS) {
    const context = await browser.newContext({
      viewport,
      locale: "de-DE",
      timezoneId: "Europe/Berlin",
    });
    const page = await context.newPage();
    const problems = [];
    page.on("pageerror", (error) => problems.push(`page error: ${error}`));
    page.on(
      "console",
      (message) =>
        message.type() === "error" &&
        problems.push(`console: ${message.text()}`),
    );
    // A request cut short by going to the next page is not a failure.
    page.on("requestfailed", (request) => {
      if (!/ERR_ABORTED/.test(request.failure()?.errorText ?? ""))
        problems.push(`request failed: ${request.url()}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 400)
        problems.push(`${response.status()} ${response.url()}`);
    });
    await login(page);
    for (const [view, texts] of Object.entries(EXPECTED)) {
      await page.goto(`${base}/artframe-studio/${view}`, {
        waitUntil: "domcontentloaded",
      });
      for (const text of texts.filter(
        (t) => viewport.width > 600 || !NOT_ON_PHONE[view]?.includes(t),
      ))
        check(
          await showsText(page, text),
          `${viewport.tag} ${view} shows "${text}"`,
        );
      await page.waitForTimeout(1500);
      check(
        (await sticksOut(page)) <= 1,
        `${viewport.tag} ${view} does not scroll sideways`,
      );
      await page.screenshot({ path: join(out, `${view}-${viewport.tag}.png`) });
      if (view !== "schedules") continue;
      await page
        .getByText("Mornings and evenings")
        .locator("visible=true")
        .first()
        .click();
      check(
        await showsText(page, "Rahmen oder Wand"),
        `${viewport.tag} the slideshow editor opens on a migrated slideshow`,
      );
      check(
        await showsText(page, "Speichern"),
        `${viewport.tag} the editor can be saved`,
      );
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(out, `editor-${viewport.tag}.png`) });
      await page.getByRole("button", { name: "Abbrechen" }).first().click();
    }
    check(
      problems.length === 0,
      `${viewport.tag}: no console error, failed request or error status (${problems.slice(0, 3).join(" | ")})`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
process.exit(failures.length ? 1 : 0);
