# live-ha: check the panel inside the dev Home Assistant

```
node lab/live-ha.mjs --out <dir> [--engine chromium|webkit] [--views wall,frames,...] [--lang de|en]
```

- Login comes from `~/.config/art-frame-studio/dev_ha_login` (`url=`, `user=`, `password=`, optional `token=`). It is never
  printed or written: every string the script prints or puts into `report.json` goes through `redact`.
- `--engine chromium` (default): every view at 1440 and 390, light and dark.
- `--engine webkit`: the Playwright devices iPhone 15, iPhone SE, iPad (gen 7) portrait and landscape, light and dark.
  This checks the panel inside the real HA in WebKit, with a login.
- `--views`: a comma list of `wall,frames,frame-detail,library,schedules,activity,settings,editor` (default all).
- `--lang`: `de` (default) or `en`.
- Per profile it also opens the library by navigation, reloads, and checks that `lib-grid` keeps its size.

Output in `--out`: one PNG per view and profile, plus `report.json` with console errors from our bundle, failed requests
(the allow list is `frame/album`, the dev HA has no app connection), horizontal overflow, elements outside the viewport,
clipped text and failed checks. The exit code is 1 on any of them, 2 on bad arguments.

The pure parts (login parsing, redaction, the layout checks, the report) live in `lab/live-ha-core.mjs` and are covered by
`test/live-ha-core.test.ts`, which needs no HA.

Limits: clipped text skips elements that clip on purpose (ellipsis, line clamp). Outside-viewport ignores elements inside
a scrolling or fixed ancestor.
