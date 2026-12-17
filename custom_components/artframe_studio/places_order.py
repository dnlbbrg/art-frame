"""Putting the places in a new order in one stored step."""

from __future__ import annotations

from dataclasses import replace
from typing import TYPE_CHECKING

from homeassistant.exceptions import ServiceValidationError

from .const import DOMAIN
from .models_places import Place


class OrderMixin:
    """The order of the places; Places stores them."""

    _places: dict[str, Place]

    if TYPE_CHECKING:

        async def _save(self) -> None: ...

    async def reorder(self, place_ids: list[str]) -> list[Place]:
        """Give the places the order of `place_ids` and return them in it; one save.

        A place that is not listed (another admin added it meanwhile) follows the listed ones in
        its own order. An unknown or repeated id changes nothing.
        """
        if len(set(place_ids)) != len(place_ids) or not set(place_ids) <= set(self._places):
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="place_not_found"
            )
        rest = sorted(
            (p for p in self._places.values() if p.id not in place_ids), key=lambda p: p.order
        )
        ordered = [self._places[i] for i in place_ids] + rest
        for order, place in enumerate(ordered):
            self._places[place.id] = replace(place, order=order)
        await self._save()
        return [self._places[p.id] for p in ordered]
