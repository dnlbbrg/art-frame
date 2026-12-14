"""Constants for Art Frame Studio."""

from __future__ import annotations

from typing import Final

DOMAIN: Final = "artframe_studio"
NAME: Final = "Art Frame Studio"

CONF_TOKEN: Final = "token"
CONF_SECRET: Final = "secret"
CONF_APP_EMAIL: Final = "app_email"
CONF_APP_PASSWORD: Final = "app_password"
CONF_DAILY_SHARE: Final = "daily_share"

DEFAULT_DAILY_SHARE: Final = 5000
MIN_DAILY_SHARE: Final = 1000
MAX_DAILY_SHARE: Final = 9500
# The share moves in whole hundreds: the options flow and the panel's set_share refuse the rest.
SHARE_STEP: Final = 100
BUDGET_RESERVE: Final = 500

STORAGE_DIR: Final = "artframe_studio"
STORAGE_VERSION: Final = 1

VARIANT_PORTRAIT: Final = (1200, 1600)
VARIANT_LANDSCAPE: Final = (1600, 1200)
# The SwitchBot cloud refuses an uploadImage body above 1 MiB with HTTP 413 (measured 2026-12-11 on
# Gen 1 and Gen 2); 650,000 bytes is a body of 866,777.
MAX_VARIANT_BYTES: Final = 650_000
MAX_UPLOAD_BYTES: Final = 40_000_000
MAX_UPLOAD_PIXELS: Final = 80_000_000
# Pixels the server decodes at the same time (fit_intake and prepare_variant cost about 8 bytes
# per source pixel, so 48 MP is about 400 MB above the interpreter). The browser keeps its three
# parallel transfers.
DECODE_BUDGET_PIXELS: Final = 48_000_000
# shortcut: policy values, not measured on a Pi; raise them if owners with large disks get warned
# too early.
DISK_RESERVE_BYTES: Final = 1_000_000_000
STORAGE_WARN_FREE_BYTES: Final = 5_000_000_000
BACKUP_WARN_BYTES: Final = 10_000_000_000
# 3: the white mat became true white (255, 255, 255; it was the warm 250, 250, 247),
# so variants cached before re-render under new keys. 4: uploads go out upright at every
# mounting (the cloud turns them), the half turn at 90 and 180 degrees is gone.
PROCESSING_VERSION: Final = 4

CONFIRM_SCHEDULE: Final = (10, 20, 30, 45, 60, 90, 120, 180)
CONFIRM_JITTER: Final = 0.15
# A confirming delivery ends at the latest this long after confirming began, counted on the
# wall clock and persisted, so a restart or a hung poll can never extend the wait.
CONFIRM_DEADLINE_SECONDS: Final = 300
# A frame that fetches an uploaded picture only when it wakes (capabilities.fetches_on_wake) keeps
# its delivery confirming, without any poll of its own, past CONFIRM_DEADLINE_SECONDS. The wait
# ends at the latest this long after confirming began (a wake rhythm may end it earlier). 2 h is
# the longest gap between two wakes the battery model accepts as a rhythm (battery_store).
WAKE_WAIT_CAP_SECONDS: Final = 2 * 60 * 60
# One confirmation poll never waits longer than this.
CONFIRM_POLL_TIMEOUT_SECONDS: Final = 45
# One library read, variant render or album listing while confirming never waits longer than this.
CONFIRM_STEP_TIMEOUT_SECONDS: Final = 60
DHASH_MAX_DISTANCE: Final = 6
# A pixel this close to the bar colour (0 to 255 per channel) counts as bar when comparing pictures.
BAR_TOLERANCE: Final = 24
# Pixels the content box of a picture is stepped in, away from the ringing at its edge.
BAR_INSET: Final = 8
# A delivery that waits this long behind another one for the same frame expires. A frame being
# offline or asleep never holds or expires one: the cloud takes the upload and the frame shows it
# at its next wake.
DELIVERY_EXPIRY_MINUTES: Final = 30
HISTORY_LENGTH: Final = 50
TRASH_RETENTION_DAYS: Final = 30

# Longest text the panel and the actions accept. Longer input is refused, never cut.
TITLE_MAX: Final = 120
DESCRIPTION_MAX: Final = 2000
TAG_MAX: Final = 40
TAGS_MAX: Final = 50
ALBUM_NAME_MAX: Final = 60
PLACE_NAME_MAX: Final = 60
BACKGROUND_NAME_MAX: Final = 80
QUERY_MAX: Final = 200
# Albums one image can be in.
ALBUMS_MAX: Final = 100
# The picture adjustments the imaging pipeline knows.
ADJUSTMENT_KEYS: Final = ("brightness", "contrast", "saturation")
LIMITS: Final = {
    "title": TITLE_MAX,
    "description": DESCRIPTION_MAX,
    "tag": TAG_MAX,
    "tags": TAGS_MAX,
    "album_name": ALBUM_NAME_MAX,
    "place_name": PLACE_NAME_MAX,
    "background_name": BACKGROUND_NAME_MAX,
    "query": QUERY_MAX,
    "albums": ALBUMS_MAX,
}
ALBUM_FRESHNESS_SECONDS: Final = 60
FRAME_ALBUM_LIMIT: Final = 10

# Longest temporary show on every path (service and panel): the panel offers up to midnight.
MAX_TEMPORARY_SECONDS: Final = 24 * 3600

PRIORITY_MANUAL: Final = 10
PRIORITY_AUTOMATION: Final = 5
PRIORITY_SCHEDULE: Final = 0

EVENT_IMAGE_SHOWN: Final = f"{DOMAIN}_image_shown"
EVENT_DELIVERY_FINISHED: Final = f"{DOMAIN}_delivery_finished"
EVENT_SLEEP_STARTED: Final = f"{DOMAIN}_sleep_started"
EVENT_SLEEP_ENDED: Final = f"{DOMAIN}_sleep_ended"

PANEL_URL_PATH: Final = "artframe-studio"
PANEL_COMPONENT: Final = "artframe-studio-panel"
STATIC_URL: Final = "/artframe_studio_static"

# Source key of images backed up from a frame's own album (library view "imports").
FRAME_IMPORT_SOURCE = "frame_import"

# Source key of the pictures shipped with the integration and added on first setup (starter.py).
STARTER_SOURCE = "starter"

# Copying frame pictures into the library (frame_sync.py): pause between background
# downloads, the daily download cap across all frames and the retry after a failure.
FRAME_SYNC_PAUSE_SECONDS: Final = 3
FRAME_SYNC_DAILY_DOWNLOADS: Final = 200
FRAME_SYNC_RETRY_SECONDS: Final = 900
