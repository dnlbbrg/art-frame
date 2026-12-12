// States of the Activity log and the day curve for `npm run lab -- --states activity`: the four phase
// columns in every row (live and finished, with and without the sub-steps of a full frame), the
// automation examples closed at the end and opened, and the curve's mid label at its longest.

/** Runs `fn` in the page with every element of the panel (shadow roots included). */
const inPanel = (fn, arg) => async (page) =>
  page.evaluate(
    async ([body, a]) => {
      const deep = (root, acc = []) => {
        for (const el of root.querySelectorAll("*")) {
          acc.push(el);
          if (el.shadowRoot) deep(el.shadowRoot, acc);
        }
        return acc;
      };
      const all = deep(document.querySelector("artframe-studio-panel").shadowRoot);
      return new Function("all", "arg", `return (${body})(all, arg);`)(all, a);
    },
    [fn.toString(), arg],
  );

/** Every finished row open; the first shown one and the first failed one went through a full frame. */
const openFinished = inPanel(async (all) => {
  const rows = all.filter((el) => el.localName === "af-activity-row");
  const full = { prepare: 1.2, backup: 2.5, evict: 1.8, upload: 3.4, confirm: 23 };
  for (const phase of ["shown", "failed"]) {
    const row = rows.find((r) => r.delivery?.phase === phase);
    // in place on the store's own entry, so the view's next render keeps it
    if (row) Object.assign(row.delivery.timings, phase === "failed" ? { prepare: 1.2, backup: 2.5, evict: 1.8 } : full);
  }
  const unconfirmed = rows.find((r) => r.delivery?.phase === "unconfirmed");
  if (unconfirmed) Object.assign(unconfirmed.delivery.timings, { prepare: 1, upload: 3, confirm: 180 });
  for (const row of rows) row.requestUpdate();
  for (const row of rows) {
    await row.updateComplete;
    const button = row.shadowRoot.querySelector("button.row[aria-expanded=false]");
    if (button) button.click();
  }
  await new Promise((r) => setTimeout(r, 400));
});

const openAuto = inPanel(async (all) => {
  const d = all.find((el) => el.localName === "af-disclosure" && el.classList.contains("auto"));
  if (!d) return;
  d.shadowRoot.querySelector("button").click();
  await new Promise((r) => setTimeout(r, 400));
});

/**
 * The day curve with a long mid label ("100 000") and a bar reaching the mid rule in `hour`
 * (now 23:00); fails when a bar runs behind the shown label or the label hides without a bar under it.
 */
const longLabel = (hour) =>
  inPanel(
    async (all, h) => {
      const curve = all.find((el) => el.localName === "af-day-curve");
      if (!curve) return;
      curve.hourly = Array.from({ length: 24 }, (_, i) => (i === h ? 120000 : 4000 + ((i * 7) % 30) * 100));
      curve.hour = 23;
      await curve.updateComplete;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await curve.updateComplete;
      const label = curve.shadowRoot.querySelector(".scale.mid span");
      const box = label.getBoundingClientRect();
      const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const shown = !label.classList.contains("off");
      const hit = [...curve.shadowRoot.querySelectorAll(".col i")].map((i) => i.getBoundingClientRect()).filter((r) => r.height > 1 && meets(r, box));
      if (shown && hit.length) console.error(`lab check: day curve: ${hit.length} bars run behind the mid label`);
      const tall = [...curve.shadowRoot.querySelectorAll(".col")].map((c, i) => ({ c: c.getBoundingClientRect(), i })).filter(({ c }) => c.right > box.left);
      const under = tall.some(({ i }) => i === h);
      if (!shown && !under) console.error(`lab check: day curve: mid label hidden with no bar under it`);
    },
    hour,
  );

/** Fails when the search field's underline runs as a second line beside the rule of its row. */
const oneRule = inPanel(async (all) => {
  const field = all.find((el) => el.localName === "af-field" && el.classList.contains("search"));
  if (!field) return;
  const row = field.parentElement;
  if (parseFloat(getComputedStyle(row).borderBottomWidth) === 0) return;
  const gap = Math.abs(row.getBoundingClientRect().bottom - field.shadowRoot.querySelector(".box").getBoundingClientRect().bottom);
  if (gap > 1) console.error(`lab check: activity: search underline ${gap.toFixed(1)} px off the row rule (two lines)`);
});

const both = (state) => [state, { ...state, name: `${state.name}-en`, lang: "en" }];

export default [
  ...both({ name: "activity", fixture: "default", route: "activity", act: oneRule }),
  ...both({ name: "activity-phases", fixture: "phases", route: "activity" }),
  ...both({ name: "activity-rows-open", fixture: "phases", route: "activity", act: openFinished }),
  ...both({ name: "activity-auto-open", fixture: "default", route: "activity", act: openAuto }),
  ...both({ name: "activity-empty", fixture: "empty", route: "activity" }),
  ...both({ name: "curve-long-19", fixture: "default", route: "settings", act: longLabel(19) }),
  ...both({ name: "curve-long-21", fixture: "default", route: "settings", act: longLabel(21) }),
];
