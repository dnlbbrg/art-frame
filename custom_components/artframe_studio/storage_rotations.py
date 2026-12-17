"""Rotation data from the outside: the 1.3 store migration and the checks of what the panel sends.

Both turn the older shapes (`windows`, `only_when`) into `rules` and `conditions`. The migration
is a pure function of the stored data; `incoming_rotation` also reads the clock-free `today` it is
given and the stored rotation of the same id.
"""

from __future__ import annotations

from datetime import date
import re
from typing import Any

from homeassistant.exceptions import ServiceValidationError
import probatio

from .const import DOMAIN
from .models_rules import TimeRule
from .models_schedule import Condition, Rotation
from .time_rules import prune_exceptions

# A Monday in the past: with `every` 1 the start date only clips before it, which is over.
MIGRATION_START_DATE = "2026-01-05"

_ID = re.compile(r"[a-z0-9_-]{1,16}")
_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
_CLOCK = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


def _iso_date(value: Any) -> str:
    """Accept a calendar date written YYYY-MM-DD in the years 1000 to 2999.

    The bound keeps the rule arithmetic (a week before the start date, an end day after an
    exception date) away from the edges of what a date can hold.
    """
    if not isinstance(value, str) or not _DATE.fullmatch(value):
        raise probatio.Invalid("expected a date as YYYY-MM-DD")
    try:
        day = date.fromisoformat(value)
    except ValueError as err:
        raise probatio.Invalid("expected a date that exists") from err
    if not 1000 <= day.year <= 2999:
        raise probatio.Invalid("expected a year from 1000 to 2999")
    return value


def _clock(value: Any) -> str:
    """Accept a wall clock time written HH:MM."""
    if not isinstance(value, str) or not _CLOCK.fullmatch(value):
        raise probatio.Invalid("expected a time as HH:MM")
    return value


def _id(value: Any) -> str:
    """Accept 1 to 16 characters of a to z, 0 to 9, underscore and dash."""
    if not isinstance(value, str) or not _ID.fullmatch(value):
        raise probatio.Invalid("expected 1 to 16 characters of a-z, 0-9, _ and -")
    return value


def _int(value: Any) -> int:
    """Accept a whole number, not a flag or a text."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise probatio.Invalid("expected a whole number")
    return value


RULE_SCHEMA = probatio.Schema(
    {
        probatio.Required("id"): _id,
        probatio.Required("start_date"): _iso_date,
        probatio.Optional("repeat", default="weekly"): probatio.In(["daily", "weekly", "monthly"]),
        probatio.Optional("every", default=1): _int,
        probatio.Optional("weekdays", default=list): [
            probatio.All(_int, probatio.Range(min=0, max=6))
        ],
        probatio.Optional("month_day", default=None): probatio.Maybe(_int),
        probatio.Optional("month_week", default=None): probatio.Maybe(_int),
        probatio.Optional("month_weekday", default=None): probatio.Maybe(_int),
        probatio.Optional("end_date", default=None): probatio.Maybe(_iso_date),
        probatio.Optional("start", default="08:00"): _clock,
        probatio.Optional("end", default="20:00"): _clock,
        probatio.Optional("end_day", default=0): probatio.All(_int, probatio.Range(min=0, max=7)),
        probatio.Optional("skip", default=list): [_iso_date],
        probatio.Optional("add", default=list): [_iso_date],
        probatio.Optional("album_id", default=""): str,
    },
    extra=probatio.REMOVE_EXTRA,
)

CONDITION_SCHEMA = probatio.Schema(
    {
        probatio.Required("kind"): probatio.In(["presence", "entity"]),
        probatio.Optional("entity_id", default=None): probatio.Maybe(str),
        probatio.Optional("persons", default=list): [str],
        probatio.Optional("state", default="on"): probatio.In(["on", "off", "home", "away"]),
    },
    extra=probatio.REMOVE_EXTRA,
)

# A window of the older panel: weekdays are range checked later, with the rule they become.
WINDOW_SCHEMA = probatio.Schema(
    {
        probatio.Required("days"): [_int],
        probatio.Required("start"): _clock,
        probatio.Required("end"): _clock,
        probatio.Optional("album_id", default=""): probatio.Maybe(str),
    },
    extra=probatio.REMOVE_EXTRA,
)


def _path(err: probatio.Invalid) -> str:
    """Return the field path of a schema failure as `every` or `skip[3]`."""
    first = err.errors[0] if isinstance(err, probatio.MultipleInvalid) else err
    path = ""
    for part in first.path:
        path += f"[{part}]" if isinstance(part, int) else (f".{part}" if path else str(part))
    return path or "value"


def _refuse(key: str, name: str, error: str) -> ServiceValidationError:
    return ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key=key,
        translation_placeholders={
            "kind" if key == "invalid_condition" else "rule": name,
            "error": error,
        },
    )


def item_name(item: Any, label: str | None, index: int) -> str:
    """Name an item of a list from the panel by its `label` field, else by its position (`#1`)."""
    name = item.get(label) if label and isinstance(item, dict) else None
    return name if isinstance(name, str) and _ID.fullmatch(name) else f"#{index + 1}"


def _run(
    schema: probatio.Schema, items: Any, key: str, label: str | None = None
) -> list[dict[str, Any]]:
    """Run the schema over a list from the panel; a failure names the item and the field.

    The item is named by its `label` field (a rule id, a condition kind) when that is a plain
    word, else by its position as `#1`.
    """
    if not isinstance(items, list):
        raise _refuse(key, "#1", "list")
    out = []
    for index, item in enumerate(items):
        name = item_name(item, label, index)
        try:
            out.append(schema(item))
        except probatio.Invalid as err:
            raise _refuse(key, name, _path(err)) from err
    return out


def _clock_padded(text: Any) -> Any:
    """Return `8:00` as `08:00`; the old windows accepted both, the rules need two digits."""
    try:
        hours, minutes = str(text).split(":")
        return f"{int(hours):02d}:{int(minutes):02d}"
    except ValueError:
        return text


def rules_from_windows(
    windows: list[dict[str, Any]], own_albums: list[str], source: str
) -> list[dict[str, Any]]:
    """Return each window as the weekly rule that is active at the same times (5.2).

    A window album the old code ignored becomes "": one of the rotation's own albums meant the
    whole source, and every window album of a rotation whose source is not "albums" was never
    read. A window without a day or with equal times never covered a minute; it stays a rule
    without a span (equal times: end_day 0) and is refused on the next save.
    """
    rules = []
    for index, window in enumerate(w for w in windows if isinstance(w, dict)):
        start = _clock_padded(window.get("start", "08:00"))
        end = _clock_padded(window.get("end", "20:00"))
        album = str(window.get("album_id") or "")
        rule = TimeRule(
            id=f"w{index + 1}",
            start_date=MIGRATION_START_DATE,
            weekdays=sorted(set(window.get("days") or [])),
            start=start,
            end=end,
            end_day=1 if end < start else 0,
            album_id="" if source != "albums" or album in own_albums else album,
        )
        rules.append(rule.to_dict())
    return rules


def entity_condition(entity_id: str) -> dict[str, Any]:
    """Return the condition an `only_when` entity becomes: it holds while the entity is on."""
    return Condition(kind="entity", entity_id=entity_id, state="on").to_dict()


def migrate_rotation_1_3(raw: dict[str, Any]) -> dict[str, Any]:
    """Return one stored rotation with `rules`, `outside` and `conditions` for its older fields."""
    own = raw.get("album_ids") or ([raw["album_id"]] if raw.get("album_id") else [])
    only_when = raw.get("only_when")
    return {
        **{k: v for k, v in raw.items() if k not in ("windows", "only_when")},
        "rules": rules_from_windows(raw.get("windows") or [], own, raw.get("source", "albums")),
        "outside": "hold",
        "conditions": [entity_condition(only_when)] if only_when else [],
    }


def incoming_rotation(data: dict[str, Any], stored: Rotation | None, today: date) -> dict[str, Any]:
    """Return the panel's rotation with rules, outside and conditions resolved for `from_dict`.

    `rules` come from the draft, else from its older `windows`, else from the stored rotation of
    the same id, else none; `outside` the draft, else stored, else "hold"; `conditions` the draft,
    else its older `only_when`, else the stored ones. Exceptions that ended long ago are dropped.
    A shape failure is `rule_invalid` or `invalid_condition` with the field path.
    """
    if "rules" in data:
        rules = _run(RULE_SCHEMA, data["rules"], "rule_invalid", "id")
    elif "windows" in data:
        windows = _run(WINDOW_SCHEMA, data["windows"], "rule_invalid")
        own = data.get("album_ids") or ([data["album_id"]] if data.get("album_id") else [])
        rules = rules_from_windows(windows, own, data.get("source", "albums"))
    else:
        rules = [rule.to_dict() for rule in stored.rules] if stored else []
    if "conditions" in data:
        conditions = _run(CONDITION_SCHEMA, data["conditions"], "invalid_condition", "kind")
    elif "only_when" in data:
        conditions = [entity_condition(data["only_when"])] if data["only_when"] else []
    else:
        conditions = [c.to_dict() for c in stored.conditions] if stored else []
    return {
        **{k: v for k, v in data.items() if k not in ("windows", "only_when")},
        "rules": [prune_exceptions(TimeRule.from_dict(r), today).to_dict() for r in rules],
        "outside": data.get("outside", stored.outside if stored else "hold"),
        "conditions": conditions,
    }
