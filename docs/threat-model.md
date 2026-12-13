# Threat model (STRIDE, one page)

Scope: the integration `custom_components/artframe_studio/` and its panel, as installed on a self-hosted Home
Assistant. Not in scope: Home Assistant core, the SwitchBot cloud, the host OS. Last reviewed 2026-12-12.

## Assets

| Asset | Where | Why it matters |
|---|---|---|
| SwitchBot OpenAPI token and secret | Config entry data (`/config/.storage/core.config_entries`) | Account-wide control of every SwitchBot device, not only frames. |
| App account refresh token | `/config/.storage/artframe_studio.app_tokens` (`runtime.py:400`); the password is never stored (`__init__.py:236` to `:238`) | Access to the SwitchBot app account, including albums. |
| Library originals | `/config/artframe_studio/library/<aa>/<uuid>/original.*` | Private photos; originals keep EXIF and GPS. Only the re-encoded variants that go to the cloud are EXIF-free (`imaging.py`). |
| Daily request budget | `/config/.storage/artframe_studio.limiter` | 10,000 calls per account and day, shared with core `switchbot_cloud` and the SwitchBot app; once used up, every SwitchBot automation of the account stops until midnight. |

## Trust boundaries

1. **HA admin vs member.** Sending, sleep and wake are open to every user (`services.py:503` to `:521`); schedules,
   deleting on a frame and `import_media` are admin services (`services.py:523` to `:533`, `SERVICE_ROLES` at `:484`);
   upload, album ZIP and own backgrounds are admin views (`http.py:165` and `:385`, `http_zip.py:47`). The panel is registered with `require_admin=False` (`panel.py`).
2. **HTTP views and signed paths.** Image, thumbnail and ZIP URLs are signed per login for one hour
   (`wire.py:37` and `:62`, `async_sign_path`).
3. **Public static bundle.** `/artframe_studio_static` serves the panel bundle and shipped backgrounds without
   authentication (`panel.py:44`); it holds no user data.
4. **SwitchBot OpenAPI** (`https://api.switch-bot.com/v1.1`, `api/openapi.py:31`): signed requests, presigned S3 URLs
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
| Information disclosure | Diagnostics or logs leak secrets or presigned URLs. | `diagnostics.py:23` redacts tokens, secrets, e-mail, password, URLs and object keys, and replaces serials by aliases. |
| Information disclosure | Every HA user sees the whole library. | By design (one household library); stated in the README. |
| Denial of service | A member or an automation burns the shared budget. | Our share (default 5,000, reserve 500 for core) caps our use; the rest of the account stays usable. |
| Elevation of privilege | A member imports from a URL or media id, which writes into the library. | `import_media` is an admin service (`async_register_admin_service`, `services.py:531` to `:533`, `SERVICE_ROLES["import_media"] == "admin"` at `:496`). |
| Elevation of privilege | The login reply steers the host name through `botRegion`. | `api/app.py:229` to `:233` accepts only `re.fullmatch(r"[a-z]{2,8}", region)` and refuses anything else. |
| Elevation of privilege | An album thumbnail URL from the app API points at a foreign host. | `FrameAlbumThumbView` fetches only when `vendor_url(entry.thumb_url)` holds (`http.py:313`, `api/openapi.py:99`): SwitchBot and its S3 hosts. |
| Tampering | Very long free text (album, place and background names) bloats stores and panel. | `Length(max=...)` with `ALBUM_NAME_MAX` and `PLACE_NAME_MAX` (60) and `BACKGROUND_NAME_MAX` (80) in `websocket.py:653`, `:678`, `:1033`, `:1050` and `:1108`. |
| Denial of service | The unofficial app API is called without limit. | `api/limiter.py:164` to `:168` refuses app calls above `APP_DAILY_SOFT_CAP = 1000` a day (`api/limiter_budget.py:39`) and `:172` blocks them for 15 minutes after a 429 or 5xx (`APP_BLOCK`, `limiter_budget.py:41`). |
| Elevation of privilege | The URL import reaches internal hosts (SSRF). | Only http(s) and globally routable addresses (`importing.py:89` to `:105`), checked again on every redirect (`importing.py:110` to `:112`). |

## Open items

| Item | Detail | Status |
|---|---|---|
| DNS rebinding shortcut in the URL import | The host name is resolved once for the check and again by aiohttp (`importing.py:89` to `:95`), so a rebinding name can pass the check and then point inside the network. Only an admin can reach it since `import_media` became admin only. | Planned: pin the checked address in a custom connector. |
| A member can drain our share | Sending is open to every user, each send costs about 10 calls. | Accepted ([decisions](decisions.md)); no per-user cap planned. |

Update this file when these land: move each closed item into the STRIDE table with its file and line.
