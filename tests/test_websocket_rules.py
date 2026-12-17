"""Tests for the command that previews the rules of a slideshow draft."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest

from tests.panel_support import FakeRuntime, setup_panel

from .rules_ws_support import KIM, WED, admin_at_noon
from .test_websocket import call

PREVIEW = "artframe_studio/rotation/preview_rules"


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


@pytest.fixture
async def client(hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, freezer: Any) -> Any:
    return await admin_at_noon(hass, hass_ws_client, freezer)


async def _preview(client: Any, rules: list[Any], **fields: Any) -> dict[str, Any]:
    reply = await call(
        client,
        {"type": PREVIEW, "rules": rules, "source": "albums", "month": "2026-12", **fields},
    )
    assert reply["success"], reply
    result: dict[str, Any] = reply["result"]
    return result


def _times(occurrence: dict[str, Any]) -> tuple[str, str, str, str]:
    return (
        occurrence["start_date"],
        occurrence["start_time"],
        occurrence["end_date"],
        occurrence["end_time"],
    )


# ----------------------------------------------------------------------------- the preview


async def test_preview_rules_returns_the_next_five_in_wall_clock(client: Any) -> None:
    result = await _preview(client, [KIM, WED])
    assert [(o["rule_id"], *_times(o)) for o in result["next"]] == [
        ("wed", "2026-12-16", "14:00", "2026-12-16", "18:00"),
        ("kim", "2026-12-19", "00:00", "2026-12-20", "18:00"),
        ("wed", "2026-12-23", "14:00", "2026-12-23", "18:00"),
        ("wed", "2026-12-30", "14:00", "2026-12-30", "18:00"),
        ("kim", "2027-01-01", "16:00", "2027-01-03", "18:00"),
    ]
    assert result["next"][1] == {
        "rule_id": "kim",
        "start_date": "2026-12-19",
        "start_time": "00:00",
        "end_date": "2026-12-20",
        "end_time": "18:00",
        "all_day": False,
        "now": False,
        "added": False,
        "clipped": True,
    }
    assert result["errors"] == []


async def test_preview_rules_lists_every_rule_at_least_once(client: Any) -> None:
    mornings = {**WED, "id": "am", "weekdays": [0, 1, 2, 3, 4], "start": "07:00", "end": "09:00"}
    weekend = {**KIM, "start_date": "2027-01-01"}
    result = await _preview(client, [mornings, weekend])
    # Five weekday mornings fill the count, the fortnightly weekend is added after them.
    assert [o["rule_id"] for o in result["next"]] == ["am"] * 5 + ["kim"]
    assert _times(result["next"][-1]) == ("2027-01-01", "16:00", "2027-01-03", "18:00")
    assert [r["rule_id"] for r in result["rules"]] == ["am", "kim"]
    assert result["rules"][1]["next"] == result["next"][-1]


async def test_preview_rules_names_week_zero_and_the_first_clipped_occurrence(client: Any) -> None:
    result = await _preview(client, [KIM, WED])
    kim, wed = result["rules"]
    assert kim["week_zero"] == "2026-12-14"
    assert kim["first"] == kim["next"]
    assert kim["first"]["clipped"] is True
    assert _times(kim["first"]) == ("2026-12-19", "00:00", "2026-12-20", "18:00")
    assert wed["week_zero"] == "2026-12-14"
    daily = await _preview(client, [{**WED, "id": "day", "repeat": "daily", "weekdays": []}])
    assert daily["rules"][0]["week_zero"] is None


async def test_preview_rules_reports_inert_exceptions(client: Any) -> None:
    # 8 January is not a fortnightly Friday and 1 January happens anyway: both do nothing now.
    exceptions = {"skip": ["2027-01-08", "2027-01-15"], "add": ["2027-01-01", "2027-01-22"]}
    result = await _preview(client, [{**KIM, **exceptions}])
    rule = result["rules"][0]
    assert (rule["inert_skip"], rule["inert_add"]) == (["2027-01-08"], ["2027-01-01"])


async def test_preview_rules_marks_the_running_occurrence_now(client: Any) -> None:
    running = {**WED, "id": "now", "repeat": "daily", "weekdays": [], "start": "10:00"}
    result = await _preview(client, [running, KIM])
    # Only the occurrence that is running now carries the flag, the next days do not.
    assert [o["now"] for o in result["next"]] == [True] + [False] * (len(result["next"]) - 1)
    assert (result["next"][0]["rule_id"], result["next"][0]["start_time"]) == ("now", "10:00")
    assert result["rules"][0]["next"]["now"] is True
    assert result["active"] is True
    assert (await _preview(client, [KIM]))["active"] is False


async def test_preview_rules_month_has_42_days_with_skipped_and_added_bars_and_their_nominal_dates(
    client: Any,
) -> None:
    kim = {**KIM, "skip": ["2027-01-15"], "add": ["2027-01-22"]}
    month = (await _preview(client, [kim], month="2027-01"))["month"]
    days = {d["date"]: d["bars"] for d in month["days"]}
    assert month["month"] == "2027-01"
    # The grid starts on the Monday on or before the 1st and holds six weeks.
    assert [d["date"] for d in month["days"]][::41] == ["2026-12-28", "2027-02-07"]
    assert len(days) == 42

    def bar(start: int, end: int, state: str, nominal: str) -> dict[str, Any]:
        return {"from": start, "to": end, "rule_id": "kim", "state": state, "nominal": nominal}

    assert days["2027-01-01"] == [bar(960, 1440, "on", "2027-01-01")]
    assert days["2027-01-02"] == [bar(0, 1440, "on", "2027-01-01")]
    assert days["2027-01-03"] == [bar(0, 1080, "on", "2027-01-01")]
    # A tap on the Sunday of a skipped weekend belongs to the Friday it started on.
    assert days["2027-01-17"] == [bar(0, 1080, "skipped", "2027-01-15")]
    assert days["2027-01-22"] == [bar(960, 1440, "added", "2027-01-22")]
    assert days["2027-01-29"] == [bar(960, 1440, "on", "2027-01-29")]
    assert days["2027-01-20"] == []


async def test_preview_rules_reports_errors_per_rule_and_leaves_them_out(client: Any) -> None:
    no_days = {**KIM, "id": "nodays", "weekdays": []}
    backwards = {**WED, "id": "back", "start": "22:00", "end": "06:00"}
    framed = {**WED, "id": "album", "album_id": "A"}
    repeated = {**WED, "start": "08:00"}
    reply = await call(
        client,
        {
            "type": PREVIEW,
            "rules": [WED, no_days, backwards, framed, repeated],
            "source": "frame",
            "month": "2026-12",
        },
    )
    result = reply["result"]
    assert result["errors"] == [
        {"rule_id": "nodays", "key": "rule_no_days"},
        {"rule_id": "back", "key": "rule_ends_before_start"},
        {"rule_id": "album", "key": "rule_album_source"},
        {"rule_id": "wed", "key": "rule_invalid"},
    ]
    assert [r["rule_id"] for r in result["rules"]] == ["wed"]
    assert {o["rule_id"] for o in result["next"]} == {"wed"}
    bars = [b for d in result["month"]["days"] for b in d["bars"]]
    assert {b["rule_id"] for b in bars} == {"wed"}


async def test_preview_rules_answers_home_assistants_today(
    client: Any, freezer: FrozenDateTimeFactory
) -> None:
    result = await _preview(client, [WED])
    assert (result["today"], result["time_zone"]) == ("2026-12-16", "Europe/Berlin")
    # 23:30 UTC is already the next day in Berlin, whatever the date in UTC says.
    freezer.move_to("2026-12-16 23:30:00+00:00")
    assert (await _preview(client, [WED]))["today"] == "2026-12-17"


async def test_preview_rules_is_admin_only(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, hass_read_only_access_token: str
) -> None:
    user = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await call(
        user, {"type": PREVIEW, "rules": [WED], "source": "albums", "month": "2026-12"}
    )
    assert reply["success"] is False
    assert reply["error"]["code"] == "unauthorized"


@pytest.mark.parametrize(
    "fields",
    [
        {"month": "2026-13"},
        {"month": "2026-1"},
        {"month": "2026-12-01"},
        {"month": "0000-01"},
        {"month": "9999-12"},
        {"count": 11},
        {"count": 0},
        {"source": "everything"},
    ],
    ids=str,
)
async def test_preview_rules_schema_refuses_a_bad_month_and_a_count_of_eleven(
    client: Any, fields: dict[str, Any]
) -> None:
    message = {"type": PREVIEW, "rules": [WED], "source": "albums", "month": "2026-12", **fields}
    reply = await call(client, message)
    assert reply["success"] is False
    assert reply["error"]["code"] == "invalid_format"
    assert (await _preview(client, [WED], count=10))["next"]


async def test_preview_rules_reports_a_malformed_rule_as_rule_invalid_and_answers_the_rest(
    client: Any,
) -> None:
    broken: list[Any] = [
        {"id": "nostart"},
        {**WED, "every": "weekly"},
        "not a rule",
        {**WED, "id": "Bad Id"},
        {**WED, "weekdays": [7]},
    ]
    result = await _preview(client, [WED, *broken])
    assert result["errors"] == [
        {"rule_id": "nostart", "key": "rule_invalid"},
        {"rule_id": "wed", "key": "rule_invalid"},
        {"rule_id": "#4", "key": "rule_invalid"},
        {"rule_id": "#5", "key": "rule_invalid"},
        {"rule_id": "wed", "key": "rule_invalid"},
    ]
    assert [r["rule_id"] for r in result["rules"]] == ["wed"]


async def test_preview_rules_is_not_ended_when_the_draft_runs_on_outside_its_rules(
    client: Any,
) -> None:
    over = {**WED, "start_date": "2026-12-01", "end_date": "2026-12-15"}
    assert (await _preview(client, [over]))["ended"] is True
    kept = await _preview(client, [over], outside="source")
    assert kept["ended"] is False
    assert kept["rules"][0]["ended"] is True  # the rule itself is over
    reply = await call(
        client,
        {"type": PREVIEW, "rules": [over], "source": "albums", "month": "2026-12", "outside": "x"},
    )
    assert reply["error"]["code"] == "invalid_format"
