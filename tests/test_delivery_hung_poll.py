"""A confirmation poll that never answers is cut off, and the log names the frame by hash."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
import pytest

from custom_components.artframe_studio.models import DeliveryPhase, log_id

from .delivery_support import (
    Env,
    delivery_env,  # noqa: F401
    delivery_fast_sleep,  # noqa: F401
)


async def test_hung_confirm_poll_is_cut_off_and_confirming_still_ends(
    env: Env,
    monkeypatch: pytest.MonkeyPatch,
    freezer: FrozenDateTimeFactory,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """A poll that never answers must not keep the delivery confirming forever."""
    monkeypatch.setattr(
        "custom_components.artframe_studio.delivery_judging.CONFIRM_POLL_TIMEOUT_SECONDS", 0.01
    )

    original = env.coordinator.poll

    async def hang(*, confirm: bool = False) -> Any:
        if confirm:
            # The freezer stops the loop clock, so move it past the poll's deadline.
            freezer.tick(timedelta(seconds=1))
            await asyncio.Event().wait()
        return await original(confirm=confirm)

    await env.start()
    with patch.object(env.coordinator, "poll", hang):
        delivery = await env.send(1)
        await env.wait_phase(delivery, DeliveryPhase.UNCONFIRMED)
    logged = " ".join(r.getMessage() for r in caplog.records if "timed out" in r.getMessage())
    assert log_id(env.info.device_id) in logged
    assert env.info.device_id not in logged
    assert env.info.name not in logged
