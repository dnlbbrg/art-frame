"""The text a person reads when a multi-frame action is refused after a frame was done."""

from __future__ import annotations

import json
from pathlib import Path
import re
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
import pytest

from custom_components.artframe_studio import services
from custom_components.artframe_studio.const import SOME_DONE_REFUSALS
from custom_components.artframe_studio.frame_sync_copy import DiskFullSyncError, FrameSyncError
from custom_components.artframe_studio.models import log_id
from tests.services_support import (
    GEN1,
    GEN2,
    _call,
    _device,
    config_dir,
    devices_mock,
    entry,
    mock_deps,
    platforms,
    spy,
)
from tests.test_services_partial_failure import _fails_for, _in_call_order

__all__ = ["config_dir", "devices_mock", "entry", "mock_deps", "platforms", "spy"]

TRANSLATIONS = Path(services.__file__).parent / "translations"


def _rendered(language: str, err: HomeAssistantError) -> str:
    """Format the raised exception's translation text with its placeholders like Home Assistant."""
    data = json.loads((TRANSLATIONS / f"{language}.json").read_text(encoding="utf-8"))
    text = data["exceptions"][err.translation_key]["message"]
    return text.format(**(err.translation_placeholders or {}))


async def _delete_two(hass: HomeAssistant, entry, error: Exception) -> tuple[Any, str, str]:
    runtime = entry.runtime_data
    runtime.app = AsyncMock()
    runtime.app.list_album.return_value = []
    done, stopped = _in_call_order(hass)
    with (
        patch.object(runtime.openapi, "delete", AsyncMock(return_value=(1, 4))),
        patch.object(runtime.syncs[done], "import_entries", AsyncMock(), create=True),
        patch.object(
            runtime.syncs[stopped], "import_entries", AsyncMock(side_effect=error), create=True
        ),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass,
            "delete_from_frame",
            {"device_id": [_device(hass, GEN1), _device(hass, GEN2)], "which": "oldest"},
        )
    return err.value, runtime.frames[done].name, runtime.frames[stopped].name


@pytest.mark.parametrize(
    ("backup_error", "german", "english"),
    [
        (
            FrameSyncError("copy"),
            "Abgeschlossen: {done}. Nicht abgeschlossen: {failed}. Nicht alle Bilder konnten vorher"
            " gesichert werden.",
            "Finished: {done}. Not finished: {failed}. Not all images could be saved first.",
        ),
        (
            DiskFullSyncError("full"),
            "Abgeschlossen: {done}. Nicht abgeschlossen: {failed}. Auf dem Server ist zu wenig"
            " Platz frei.",
            "Finished: {done}. Not finished: {failed}. The server has too little free space.",
        ),
    ],
)
async def test_a_refused_backup_after_a_deleted_frame_reads_correctly(
    hass: HomeAssistant, entry, backup_error: Exception, german: str, english: str
) -> None:
    err, done, stopped = await _delete_two(hass, entry, backup_error)
    names = {"done": done, "failed": stopped}
    assert _rendered("de", err) == german.format(**names)
    assert _rendered("en", err) == english.format(**names)
    for text in (_rendered("de", err), _rendered("en", err)):
        assert ".." not in text


async def test_an_unknown_refusal_after_a_finished_frame_has_no_english_in_german(
    hass: HomeAssistant, entry, caplog: pytest.LogCaptureFixture
) -> None:
    runtime = entry.runtime_data
    done, refused = _in_call_order(hass)
    with (
        patch.object(
            runtime.openapi,
            "next",
            new=AsyncMock(side_effect=_fails_for(refused, HomeAssistantError("Some English."))),
        ),
        pytest.raises(HomeAssistantError) as err,
    ):
        await _call(hass, "next", {"device_id": [_device(hass, GEN1), _device(hass, GEN2)]})
    names = runtime.frames[done].name, runtime.frames[refused].name
    assert _rendered("de", err.value) == (
        f"Die Aktion wurde angehalten. Abgeschlossen: {names[0]}. Nicht abgeschlossen: {names[1]}."
    )
    assert _rendered("en", err.value) == (
        f"The action was stopped. Finished: {names[0]}. Not finished: {names[1]}."
    )
    assert "English" not in _rendered("de", err.value)
    # The log names the finished frame by its hash, never by its name or serial.
    assert f"Stopped after {log_id(done)}: Some English." in caplog.text
    assert names[0] not in caplog.text
    assert done not in caplog.text


@pytest.mark.parametrize("key", sorted(SOME_DONE_REFUSALS))
def test_every_refusal_with_a_some_done_text_has_it_in_every_language(key: str) -> None:
    for name in ("strings", "translations/en", "translations/de"):
        path = TRANSLATIONS.parent / f"{name}.json"
        exceptions = json.loads(path.read_text(encoding="utf-8"))["exceptions"]
        text = exceptions[f"{key}_some_done"]["message"]
        assert "{done}" in text
        assert "{failed}" in text
        assert ".." not in text
        # show, restore and delete share the text, so it names none of them
        assert not re.search(
            r"\b(sent|deleted|restored|gesendet|gelöscht|wiederhergestellt)\b", text
        )
