"""The decode budget: pixels in flight are capped, waiters are FIFO, nothing deadlocks."""

from __future__ import annotations

import asyncio
from io import BytesIO

from PIL import Image
import pytest

from custom_components.artframe_studio import decode_gate

MP = 1_000_000


class _Hass:
    """Just enough of HomeAssistant: a data dict and an executor that yields to the loop."""

    def __init__(self) -> None:
        self.data: dict = {}

    async def async_add_executor_job(self, func, *args):
        await asyncio.sleep(0.01)
        return func(*args)


class _Probe:
    """Records the pixels in flight and the peak while jobs run."""

    def __init__(self) -> None:
        self.now = 0
        self.peak = 0
        self.order: list[int] = []

    def job(self, pixels: int) -> int:
        self.order.append(pixels)
        return pixels


async def _run(hass: _Hass, probe: _Probe, pixels: int) -> None:
    gate = hass.data.setdefault(decode_gate._GATE_KEY, decode_gate.PixelGate())

    def work() -> int:
        return probe.job(pixels)

    await gate.acquire(pixels)
    probe.now += pixels
    probe.peak = max(probe.peak, probe.now)
    try:
        await hass.async_add_executor_job(work)
    finally:
        probe.now -= pixels
        gate.release(pixels)


async def test_three_24mp_serialize_to_two_at_a_time() -> None:
    hass, probe = _Hass(), _Probe()
    await asyncio.gather(*(_run(hass, probe, 24 * MP) for _ in range(3)))
    assert probe.peak == 48 * MP


async def test_three_16mp_run_together() -> None:
    hass, probe = _Hass(), _Probe()
    await asyncio.gather(*(_run(hass, probe, 16 * MP) for _ in range(3)))
    assert probe.peak == 48 * MP


async def test_two_48mp_serialize() -> None:
    hass, probe = _Hass(), _Probe()
    await asyncio.gather(*(_run(hass, probe, 48 * MP) for _ in range(2)))
    assert probe.peak == 48 * MP


async def test_one_80mp_runs_alone_and_others_wait() -> None:
    hass, probe = _Hass(), _Probe()
    await asyncio.gather(_run(hass, probe, 80 * MP), _run(hass, probe, 1 * MP))
    assert probe.peak == 80 * MP
    assert probe.order == [80 * MP, 1 * MP]


async def test_waiters_are_served_in_arrival_order() -> None:
    hass, probe = _Hass(), _Probe()
    await asyncio.gather(
        _run(hass, probe, 40 * MP), _run(hass, probe, 20 * MP), _run(hass, probe, 1 * MP)
    )
    assert probe.order == [40 * MP, 20 * MP, 1 * MP]


async def test_budget_is_released_when_the_job_raises() -> None:
    hass = _Hass()

    def boom() -> None:
        raise ValueError("decode failed")

    with pytest.raises(ValueError):
        await decode_gate.run_gated(hass, 48 * MP, boom)
    assert await asyncio.wait_for(decode_gate.run_gated(hass, 48 * MP, lambda: 7), 1) == 7


async def test_budget_is_released_when_a_waiter_is_cancelled() -> None:
    gate = decode_gate.PixelGate()
    await gate.acquire(40 * MP)
    waiter = asyncio.create_task(gate.acquire(40 * MP))
    behind = asyncio.create_task(gate.acquire(4 * MP))
    await asyncio.sleep(0)
    waiter.cancel()
    await asyncio.wait_for(behind, 1)  # no longer stuck behind the cancelled head
    gate.release(4 * MP)
    gate.release(40 * MP)
    await asyncio.wait_for(gate.acquire(48 * MP), 1)


async def test_budget_is_released_when_a_running_job_is_cancelled() -> None:
    hass = _Hass()
    task = asyncio.create_task(decode_gate.run_gated(hass, 48 * MP, lambda: None))
    await asyncio.sleep(0)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    await asyncio.wait_for(decode_gate.run_gated(hass, 48 * MP, lambda: None), 1)


def test_pixel_count_reads_the_header_and_survives_garbage() -> None:
    out = BytesIO()
    Image.new("RGB", (30, 20)).save(out, "PNG")
    assert decode_gate.pixel_count(out.getvalue()) == 600
    assert decode_gate.pixel_count(b"not a picture") == 1
