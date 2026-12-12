# Look gate files

`lab/look-gate.mjs` runs every `lab/gates/*.mjs` in name order after its own checks. One file per gate
(`<key>.mjs`); do not append to another gate's file or to `look-gate.mjs`.

```js
export default {
  name: "house-data",
  // page: a Playwright page, or null when the gate runs from the command line without a browser
  // ctx: { shotsDir: string | null, srcDir: string }
  // return a list of failure strings, nothing when it passes. A throw counts as a failure.
  async run(page, ctx) { return []; },
};
```

Lab states live in `lab/states/<key>.mjs` (default export: a list of `{ name, fixture, route, lang?, act? }`)
and run with `npm run lab -- --state-file <key>`.
