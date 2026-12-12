# Threat model (STRIDE, one page)

Scope: the integration `custom_components/artframe_studio/` and its panel, as installed on a self-hosted Home
Assistant. Not in scope: Home Assistant core, the SwitchBot cloud, the host OS. Last reviewed 2026-12-12.

## Assets

| Asset | Where | Why it matters |
|---|---|---|
| SwitchBot OpenAPI token and secret | Config entry data (`/config/.storage/core.config_entries`) | Account-wide control of every SwitchBot device, not only frames. |
| App account refresh token | `/config/.storage/artframe_studio.app_tokens` (`runtime.py:392`); the password is never stored (`__init__.py:233`) | Access to the SwitchBot app account, including albums. |
| Library originals | `/config/artframe_studio/library/<aa>/<uuid>/original.*` | Private photos; originals keep EXIF and GPS. Only the re-encoded variants that go to the cloud are EXIF-free (`imaging.py`). |
| Daily request budget | `/config/.storage/artframe_studio.limiter` | 10,000 calls per account and day, shared with core `switchbot_cloud` and the SwitchBot app; once used up, every SwitchBot automation of the account stops until midnight. |

## Trust boundaries

1. **HA admin vs member.** Sending, sleep and wake are open to every user (`services.py:540` to `:559`); schedules and
   deleting on a frame are admin services (`services.py:561` to `:569`); upload, album ZIP and own backgrounds are
   admin views (`http.py:176`, `:348`, `:432`). The panel is registered with `require_admin=False` (`panel.py`).
2. **HTTP views and signed paths.** Image, thumbnail and ZIP URLs are signed per login for one hour
   (`wire.py:33` to `:45`, `async_sign_path`).
3. **Public static bundle.** `/artframe_studio_static` serves the panel bundle and shipped backgrounds without
   authentication (`panel.py:43`); it holds no user data.
4. **SwitchBot OpenAPI** (`https://api.switch-bot.com/v1.1`, `api/openapi.py:32`): signed requests, presigned S3 URLs
   in replies.
5. **SwitchBot app API** (`account.api.switchbot.net`, `wonderlabs.<region>.api.switchbot.net`, `api/app.py:33` to
   `:40`) and the presigned URLs it returns for album pictures.
6. **URL import** (`importing.py`): fetches a user-given http(s) URL from the HA host.
7. **media_source** (`media_source.py`): browse and import from other HA media sources.

## STRIDE

| Threat | Example | Mitigation today |
|---|---|---|
| Spoofing | A stolen signed image URL is replayed. | Signatures expire after one hour and are bound to the login's refresh token. |
| Tampering | A crafted image exhausts memory or disk. | Byte and pixel caps (`const.py`: 40 MB, 80 MP), decode budget (`decode_gate.py`), disk reserve of 1 GB. |
| Repudiation | Who sent which picture? | Each frame keeps its last 50 deliveries (`delivery.py`, `HISTORY_LENGTH` in `const.py`); the `artframe_studio_image_shown` and `artframe_studio_delivery_finished` events land in the HA event log. The user who sent is not recorded. |
| Information disclosure | Diagnostics or logs leak secrets or presigned URLs. | `diagnostics.py:22` redacts tokens, secrets, e-mail, password, URLs and object keys, and replaces serials by aliases. |
| Information disclosure | Every HA user sees the whole library. | By design (one household library); stated in the README. |
| Denial of service | A member or an automation burns the shared budget. | Our share (default 5,000, reserve 500 for core) caps our use; the rest of the account stays usable. |
| Elevation of privilege | The URL import reaches internal hosts (SSRF). | Only http(s) and globally routable addresses (`importing.py:89` to `:105`), checked again on every redirect (`importing.py:108` to `:112`). |

## Open items

| Item | Detail | Status |
|---|---|---|
| `import_media` open to non-admins, plus the DNS rebinding shortcut | `import_media` is registered for every user (`services.py:548`). The host name is resolved once for the check and again by aiohttp (`importing.py:89` to `:95`), so a rebinding name can pass the check and then point inside the network. | Planned: admin only, or pin the checked address. |
| `botRegion` goes into the host name unchecked | `api/app.py:226` takes `botRegion` from the login reply and builds `wonderlabs.<region>.api.switchbot.net` with it. | Planned: allow-list of region slugs. |
| `thumb_url` accepts any host | `http.py:298` fetches any http(s) URL the app API returned for an album thumbnail. | Planned: allow only SwitchBot and its S3 hosts. |
| A member can drain our share | Sending is open to every user, each send costs about 10 calls. | Accepted ([decisions](decisions.md)); no per-user cap planned. |
| No length caps on free text | Album and plan names only require `min=1` (`websocket.py:589`, `:614`). | Planned. |
| App API is only tallied | `api/limiter.py:156` counts app calls but never refuses them. | Planned soft cap. |

Update this file when these land: move each closed item into the STRIDE table with its file and line.
