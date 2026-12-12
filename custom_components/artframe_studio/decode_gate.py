"""Budget of pixels in flight for the blocking image decodes (fit_intake, prepare_variant).

Waiters are served in arrival order, a
picture larger than the budget runs alone once nothing else is in flight, and the budget comes
back on success, error and cancel.
"""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable
from io import BytesIO
from typing import Any

from homeassistant.core import HomeAssistant
from PIL import Image

from .const import DECODE_BUDGET_PIXELS, DOMAIN

_GATE_KEY = f"{DOMAIN}_decode_gate"


class PixelGate:
    """FIFO gate on the sum of pixels being decoded."""

    def __init__(self) -> None:
        """Start with nothing in flight."""
        self._in_flight = 0
        self._waiters: deque[tuple[int, asyncio.Future[None]]] = deque()

    def _fits(self, pixels: int) -> bool:
        return self._in_flight == 0 or self._in_flight + pixels <= DECODE_BUDGET_PIXELS

    def _wake(self) -> None:
        while self._waiters and self._fits(self._waiters[0][0]):
            pixels, future = self._waiters.popleft()
            if future.cancelled():
                continue
            self._in_flight += pixels
            future.set_result(None)

    async def acquire(self, pixels: int) -> None:
        """Wait until pixels fit into the budget (or nothing else is in flight)."""
        if not self._waiters and self._fits(pixels):
            self._in_flight += pixels
            return
        future: asyncio.Future[None] = asyncio.get_running_loop().create_future()
        entry = (pixels, future)
        self._waiters.append(entry)
        try:
            await future
        except asyncio.CancelledError:
            if future.done() and not future.cancelled():
                self.release(pixels)  # granted in the same tick as the cancel
            else:
                if entry in self._waiters:
                    self._waiters.remove(entry)
                self._wake()  # the head may have been the one that blocked the rest
            raise

    def release(self, pixels: int) -> None:
        """Give pixels back and let the waiters in."""
        self._in_flight -= pixels
        self._wake()


def pixel_count(data: bytes) -> int:
    """Return the pixels of a picture from its header, 1 when unreadable (the decode refuses it)."""
    try:
        with Image.open(BytesIO(data)) as image:
            return max(1, image.width * image.height)
    except Exception:
        return 1


async def run_gated(hass: HomeAssistant, pixels: int, func: Callable[..., Any], *args: Any) -> Any:
    """Run a blocking decode in the executor once its pixels fit into the budget."""
    gate: PixelGate = hass.data.setdefault(_GATE_KEY, PixelGate())
    await gate.acquire(pixels)
    try:
        return await hass.async_add_executor_job(func, *args)
    finally:
        gate.release(pixels)
