# Release checklist

Distilled from the HACS publishing requirements. Copy the list into the release
issue or notes and tick every line. Steps are in [MANUAL.md section 4](../MANUAL.md#4-release).

- [ ] Local gates green: ruff, ruff format, mypy, pytest, `npm test`, `npx tsc --noEmit`, `check-copy.mjs`
      (`MANUAL.md` section 2).
- [ ] Bundle rebuilt and committed, `node frontend/scripts/check-bundle.mjs` green.
- [ ] Lab gates in `frontend/lab/` green on the release build.
- [ ] HACS action (`hacs/action`, category integration) green without `ignore`.
- [ ] hassfest action green.
- [ ] `uvx --python 3.14 pip-audit -r requirements_test.txt` run; findings owned by core recorded in
      `docs/decisions.md`.
- [ ] Version equal in `manifest.json`, `pyproject.toml` and `frontend/package.json`, and equal to the tag
      (`v<version>`).
- [ ] `CHANGELOG.md` section for the version, breaking changes as one alert on top, `scripts/release-notes.sh <version>`
      green.
- [ ] `README.md` current (install, setup, removal, data and privacy, daily limit).
- [ ] Brand images present in `custom_components/artframe_studio/brand/` (at least `icon.png`).
- [ ] `hacs.json` minimum Home Assistant version is the oldest version tested.
- [ ] Repository public, description and topics set, issues enabled, licence file present.
- [ ] Restore drill done for this release; date written in [MANUAL.md section 7](../MANUAL.md#7-backup-and-restore-drill).
- [ ] Full GitHub release created with `scripts/release-notes.sh <version> --publish` (title = tag), no ZIP asset.
