"""Turn the quiet hours old rotations stored into sleep plans, once."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.storage import Store

from .models_schedule import SleepPlan
from .scheduler_windows import _minutes
from .store_data import stored_dict

_LOGGER = logging.getLogger(__name__)


async def migrate_quiet_hours(rotations_store: Store[dict[str, Any]]) -> list[SleepPlan]:
    """Return each rotation's old quiet hours as its own plan.

    Equal times were inert in the old helper (never true), so they create no plan: copying
    them would turn them into 24 hours of sleep. A disabled rotation's plan starts
    disabled, because a disabled rotation's quiet hours did nothing and must not silence
    other rotations through the union.
    """
    raw = stored_dict(await rotations_store.async_load(), rotations_store.key)
    plans: list[SleepPlan] = []
    for rotation in raw.get("rotations", []):
        quiet = rotation.get("quiet_hours")
        if not quiet:
            continue
        try:
            start, end = (_minutes(v) for v in quiet)
        except ServiceValidationError, ValueError:
            _LOGGER.info("Invalid quiet hours of a rotation are not migrated")
            continue
        if start == end:
            _LOGGER.info("Equal quiet hours %s were inert and are not migrated", quiet[0])
            continue
        plans.append(
            SleepPlan(
                id=f"quiet_{rotation['id']}",
                name=None,
                origin_rotation_id=rotation["id"],
                target_type=rotation["target_type"],
                target_id=rotation["target_id"],
                windows=[
                    {
                        "days": list(range(7)),
                        "start": f"{start // 60:02d}:{start % 60:02d}",
                        "end": f"{end // 60:02d}:{end % 60:02d}",
                    }
                ],
                enabled=bool(rotation.get("enabled", True)),
            )
        )
    return plans
