"""Diagnostics never leak a secret."""

from __future__ import annotations

import asyncio
from collections.abc import Coroutine
import json
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from hypothesis import HealthCheck, given, settings, strategies as st
from pytest_homeassistant.common import MockConfigEntry

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.diagnostics import async_get_config_entry_diagnostics
from custom_components.artframe_studio.models import (
    Delivery,
    DeliveryPhase,
    FrameStatus,
    ReportedImage,
)
from tests.panel_support import FakeRuntime, panel_rt  # noqa: F401

# --------------------------------------------------------------------------------------------
# Diagnostics never leak a secret, hypothesis through the hass bridge
# --------------------------------------------------------------------------------------------

_SAFE = st.text(
    alphabet="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", min_size=8
)
_PASSWORD = st.text(
    alphabet=st.characters(codec="ascii", exclude_categories=["Cc"], exclude_characters='"\\'),
    min_size=8,
)
_WRAPS = [
    "download of {} failed",
    "({})",
    "url={};retry",
    "<{}>",
    "HTTP 403 for {}",
    "{}",
    "error: '{}'",
]


def call(hass: HomeAssistant, coro: Coroutine[Any, Any, Any]) -> Any:
    """Run a coroutine on the hass loop from the hypothesis worker thread."""
    return asyncio.run_coroutine_threadsafe(coro, hass.loop).result(timeout=30)


def _signed_url(scheme: str, account: str, credential: str, signature: str, first: bool) -> str:
    query = [f"X-Amz-Credential={credential}", f"X-Amz-Signature={signature}"]
    if not first:
        query.insert(0, "x-id=GetObject")
    return f"{scheme}://bucket.s3.amazonaws.com/{account}/AA01/main/x.jpg?" + "&".join(query)


async def test_diagnostics_never_leak_a_secret(hass: HomeAssistant, rt: FakeRuntime) -> None:
    runs: list[str] = []

    @settings(
        max_examples=200,
        deadline=None,
        derandomize=True,
        database=None,
        suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
    )
    @given(
        token=_SAFE,
        secret=_SAFE,
        email=_SAFE,
        password=_PASSWORD,
        account=_SAFE,
        credential=_SAFE,
        signature=_SAFE,
        scheme=st.sampled_from(["https", "http", "HTTPS"]),
        first=st.booleans(),
        wrap=st.sampled_from(_WRAPS),
        refresh=_SAFE,
    )
    def check(**v: Any) -> None:
        secrets = {
            "token": f"tok-{v['token']}",
            "secret": f"sec-{v['secret']}",
            "email": f"u{v['email']}@example.com",
            "password": f"pw-{v['password']}",
            "account": f"acct-{v['account']}",
            "credential": f"cred-{v['credential']}",
            "signature": f"sig-{v['signature']}",
            "refresh": f"rt-{v['refresh']}",
        }
        url = _signed_url(
            v["scheme"],
            secrets["account"],
            secrets["credential"],
            secrets["signature"],
            v["first"],
        )
        key = f"{secrets['account']}/AA01/main/x.jpg"
        entry = MockConfigEntry(
            domain=DOMAIN,
            data={"token": secrets["token"], "secret": secrets["secret"]},
            options={
                "app_email": secrets["email"],
                "app_password": secrets["password"],
                "refresh_token": secrets["refresh"],
                "access_token": secrets["refresh"],
            },
            unique_id=secrets["token"],
        )
        entry.runtime_data = rt
        now = dt_util.utcnow()
        status = FrameStatus("F1", True, 80, 0, "1.0", ReportedImage(key, url, now), now)
        for coordinator in rt.coordinators.values():
            coordinator.data = status
        failed = Delivery(
            id="d1",
            device_id="F1",
            image_id="img",
            variant_key="k",
            priority=0,
            phase=DeliveryPhase.FAILED,
            created_at=now,
            updated_at=now,
            source="test",
            error=v["wrap"].format(url),
        )
        rt.queues["F1"].deliveries = [failed]  # type: ignore[attr-defined]
        data = call(hass, async_get_config_entry_diagnostics(hass, entry))
        runs.append(url)
        text = json.dumps(data, default=str)
        leaked = {n: s for n, s in secrets.items() if json.dumps(s)[1:-1] in text or s in text}
        assert leaked == {}, (leaked, text)

    await hass.async_add_executor_job(check)
    assert len(runs) == 200
