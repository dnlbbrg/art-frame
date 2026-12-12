# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub: open the repository's **Security** tab and choose
**Report a vulnerability** (private security advisory). Do not open a public issue for a vulnerability.

Include the Art Frame Studio version, the Home Assistant version and the steps to reproduce. Never include a
SwitchBot token or secret, an app account password, a signed or presigned URL, or your diagnostics file unchecked.

The maintainer answers in the advisory thread. Fixes ship as a new release; the advisory is published once the release is out.

## Supported versions

Only the latest release receives security fixes.

## Scope

The integration in `custom_components/artframe_studio/` and its panel. Weaknesses of Home Assistant core or the
SwitchBot cloud belong to those projects. The threat model is in [docs/threat-model.md](docs/threat-model.md).
