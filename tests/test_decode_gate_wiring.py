"""Every blocking image decode in the integration goes through the decode budget."""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio import media_source, services
from custom_components.artframe_studio.decode_gate import PixelGate
from custom_components.artframe_studio.library import Library
from tests.panel_support import FakeRuntime, png, setup_panel
from tests.test_http import BASE, form
from tests.test_library import frame


@pytest.fixture
def acquired(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    """Record the pixels every gate acquire asks for."""
    calls: list[int] = []
    real = PixelGate.acquire

    async def spy(self: PixelGate, pixels: int) -> None:
        calls.append(pixels)
        await real(self, pixels)

    monkeypatch.setattr(PixelGate, "acquire", spy)
    return calls


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    return await setup_panel(hass, tmp_path)


async def test_upload_view_is_gated(rt: FakeRuntime, hass_client, acquired: list[int]) -> None:
    client = await hass_client()
    reply = await client.post(f"{BASE}/upload", data=form(png(size=(40, 30))))
    assert reply.status == 200
    assert acquired == [1200]  # one gated job: intake check, optimising, thumbnail and look


async def test_media_import_is_gated(
    hass: HomeAssistant, rt: FakeRuntime, acquired: list[int]
) -> None:
    play = SimpleNamespace(mime_type="image/png")
    with (
        patch.object(media_source, "async_resolve_image", AsyncMock(return_value=play)),
        patch.object(media_source, "_fetch", AsyncMock(return_value=png(size=(40, 30)))),
    ):
        await media_source.async_import_media(hass, rt.library, "media-source://x")
    assert acquired == [1200]


async def test_service_store_is_gated(
    hass: HomeAssistant, rt: FakeRuntime, acquired: list[int]
) -> None:
    await services._store(hass, rt, png(size=(40, 30)), title=None, source="service")
    assert acquired == [1200]


async def test_background_is_gated(rt: FakeRuntime, acquired: list[int]) -> None:
    await rt.places.add_background(png(size=(40, 30)), "Flur")
    assert acquired == [1200]


async def test_variant_is_gated(hass: HomeAssistant, tmp_path: Path, acquired: list[int]) -> None:
    lib = Library(hass, tmp_path / "library")
    await lib.load()
    image = await lib.add(png(size=(40, 30)), title=None, source="u")
    acquired.clear()
    await lib.variant(image, frame(), "cover")
    assert acquired == [1200]
