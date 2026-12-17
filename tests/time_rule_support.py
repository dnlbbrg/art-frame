"""Helpers for the pure time rule engine tests."""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.time_rules_zone import Span

BERLIN = ZoneInfo("Europe/Berlin")


def rule(rule_id: str = "r", start_date: str = "2026-12-16", **fields: Any) -> TimeRule:
    """Build a rule; fields not given keep the model defaults (weekly, every 1, 08:00 to 20:00)."""
    return TimeRule(id=rule_id, start_date=start_date, **fields)


def day(text: str) -> date:
    """Return the date of an ISO string."""
    return date.fromisoformat(text)


def berlin(text: str) -> datetime:
    """Return an aware Berlin datetime from "YYYY-MM-DD HH:MM"."""
    return datetime.fromisoformat(text).replace(tzinfo=BERLIN)


def utc(text: str) -> datetime:
    """Return an aware UTC datetime from "YYYY-MM-DD HH:MM"."""
    return datetime.fromisoformat(text).replace(tzinfo=UTC)


def local(span: Span, zone: ZoneInfo = BERLIN) -> tuple[str, str]:
    """Return a span as two local "YYYY-MM-DD HH:MM" strings."""
    fmt = "%Y-%m-%d %H:%M"
    return span.start.astimezone(zone).strftime(fmt), span.end.astimezone(zone).strftime(fmt)
