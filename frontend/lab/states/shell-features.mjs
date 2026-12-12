/**
 * Lab states of the shell features. `act` runs the app-connection gate against the live page, so its
 * needs_login branch (click the banner action, read the pushState target) runs in the appNeedsLogin fixture and
 * its absence check in the default one. A gate failure is an act error, which the lab counts and prints.
 * Run: npm run lab -- --state-file shell-features
 */
import { resolve } from "node:path";
import gate from "../gates/app-connection.mjs";

// the lab runs from the frontend folder (npm run lab)
const srcDir = resolve("src");

export const judge = async (page) => {
  const fails = await gate.run(page, { srcDir });
  if (fails.length) throw new Error(fails.join("; "));
};

export default [
  { name: "banner-needs-login", fixture: "appNeedsLogin", route: "wall", act: judge },
  { name: "banner-settings-noapp", fixture: "appauth", route: "settings", act: judge },
  { name: "banner-none", fixture: "default", route: "wall", act: judge },
];
