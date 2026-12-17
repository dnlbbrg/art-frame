"""Tests that the vendor's signed link and account object keys stay in Home Assistant."""

from __future__ import annotations

import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio import wire
from custom_components.artframe_studio.models import FrameOrigin, FrameStatus, ReportedImage
from tests.panel_support import FakeRuntime, png, setup_panel
from tests.test_websocket import call

KEY = "acct-7f3a9c/AA0000000001/main/picture-1.jpg"
LINK = f"https://bucket.s3.amazonaws.com/{KEY}?X-Amz-Credential=cred-9&X-Amz-Signature=secret-9"


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


def _report(rt: FakeRuntime, key: str) -> None:
    rt.coordinators["F1"].data = FrameStatus(
        "F1", True, 80, 0, "1.0", ReportedImage(key, LINK, dt_util.utcnow()), dt_util.utcnow()
    )


async def test_bootstrap_hides_the_vendor_link_and_the_account_key(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    _report(rt, KEY)
    rt.coordinators["F1"].cached = png((1, 1, 1))
    rt.coordinators["F1"].cached_key = KEY
    await rt.library.add(
        png((2, 2, 2)),
        title="seen",
        source="frame_import",
        protected=True,
        origin=FrameOrigin("F1", None, KEY, dt_util.utcnow()),
    )
    client = await hass_ws_client(hass)
    boot = await call(client, {"type": "artframe_studio/bootstrap"})
    listed = await call(client, {"type": "artframe_studio/library/list"})
    assert boot["success"] and listed["success"]
    text = json.dumps([boot, listed])
    assert "X-Amz-" not in text
    assert "secret-9" not in text
    assert "acct-7f3a9c" not in text
    assert "AA0000000001/main" not in text
    frame = next(f for f in boot["result"]["frames"] if f["info"]["device_id"] == "F1")
    assert "url" not in frame["status"]["reported"]
    assert frame["status"]["reported"]["object_key"] == wire.public_key(KEY)
    version = parse_qs(urlsplit(frame["current_url"]).query)["v"][0]
    assert version.startswith(f"{wire.public_key(KEY)}-")
    assert listed["result"]["images"][0]["origins"][0]["object_key"] == wire.public_key(KEY)


def test_the_public_key_tells_pictures_apart_and_is_stable() -> None:
    assert wire.public_key(KEY) == wire.public_key(KEY)
    assert wire.public_key(KEY) != wire.public_key(KEY.replace("picture-1", "picture-2"))
    assert wire.public_key(None) is None
    assert KEY not in (wire.public_key(KEY) or "")
