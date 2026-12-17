# ruff: noqa: E501, RUF001
"""Screen copy for an Estimate, German (du form) and English.

Rules: durations round outward (the low end down, the high end up), each end in its own
unit; a "mindestens" date rounds down; numbers stay with their unit and dates stay on one
line (no-break spaces); no dash as punctuation; no comma next to "und".
"""

from __future__ import annotations

from datetime import datetime, timedelta
import math

from custom_components.artframe_studio.battery_fit import MIN_DROP_STEPS
from custom_components.artframe_studio.battery_model import VENDOR, Estimate, Reason, Status
from custom_components.artframe_studio.battery_what_if import WhatIf

NB = " "
MONTHS_DE = [
    "Januar",
    "Februar",
    "März",
    "April",
    "Mai",
    "Juni",
    "Juli",
    "August",
    "September",
    "Oktober",
    "November",
    "Dezember",
]
MONTHS_EN = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
]
WEEKDAYS_DE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]
WEEKDAYS_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTH_DAYS = 30.44
# Under this many days a date names the weekday too.
SHORT_DAYS = 14
# Under this many days an "at least" date names the day: rounding down to a third of a month
# would drop up to 10 days, a third of a one month bound. From here on span() counts months.
DAY_DATE_DAYS = 56


def _year(at: datetime, now: datetime, text: str) -> str:
    return text if at.year == now.year else f"{text}{NB}{at.year}"


def when(at: datetime, lang: str) -> str:
    """'Mitte März' / 'mid March'. The caller adds the year."""
    part = 0 if at.day <= 10 else 1 if at.day <= 20 else 2
    if lang == "de":
        return f"{('Anfang', 'Mitte', 'Ende')[part]}{NB}{MONTHS_DE[at.month - 1]}"
    return f"{('early', 'mid', 'late')[part]}{NB}{MONTHS_EN[at.month - 1]}"


def when_floor(at: datetime) -> datetime:
    """The last day of the last third of a month that ends on or before `at`.

    A "mindestens" date must not promise more than the bound: a bound on the 11th reads
    "Anfang", which ends on the 10th, not "Mitte", which runs to the 20th.
    """
    month_end = (at.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)
    if at.day == month_end.day:
        return at
    if at.day >= 20:
        return at.replace(day=20)
    if at.day >= 10:
        return at.replace(day=10)
    return at.replace(day=1) - timedelta(days=1)


def day_text(at: datetime, lang: str, weekday: bool = False) -> str:
    """'Montag, 14. Dezember' / 'Monday 14 December'."""
    if lang == "de":
        text = f"{at.day}.{NB}{MONTHS_DE[at.month - 1]}"
        return f"{WEEKDAYS_DE[at.weekday()]}, {text}" if weekday else text
    text = f"{at.day}{NB}{MONTHS_EN[at.month - 1]}"
    return f"{WEEKDAYS_EN[at.weekday()]} {text}" if weekday else text


def _unit(days: float) -> tuple[float, tuple[str, str], tuple[str, str]]:
    if days < 14:
        return 1.0, ("Tag", "Tage"), ("day", "days")
    if days < 56:
        return 7.0, ("Woche", "Wochen"), ("week", "weeks")
    if days < 730:
        return MONTH_DAYS, ("Monat", "Monate"), ("month", "months")
    return 365.0, ("Jahr", "Jahre"), ("year", "years")


def _amount(days: float, lang: str, up: bool) -> tuple[int, str, float]:
    size, de, en = _unit(days)
    n = max(1, math.ceil(days / size - 1e-9) if up else math.floor(days / size + 1e-9))
    names = de if lang == "de" else en
    return n, names[n != 1], size


def span(low: float, high: float | None, lang: str) -> str:
    """'3 bis 4 Monate', '2 Wochen bis 5 Monate', 'etwa 3 Monate', 'mindestens 3 Monate'."""
    lo, lo_name, lo_size = _amount(low, lang, up=False)
    if high is None:
        word = "mindestens" if lang == "de" else "at least"
        return f"{word} {lo}{NB}{lo_name}"
    hi, hi_name, hi_size = _amount(high, lang, up=True)
    link = "bis" if lang == "de" else "to"
    if hi_size != lo_size:
        return f"{lo}{NB}{lo_name} {link} {hi}{NB}{hi_name}"
    if hi <= lo:
        word = "etwa" if lang == "de" else "about"
        return f"{word} {lo}{NB}{lo_name}"
    return f"{lo} {link} {hi}{NB}{hi_name}"


def _cap_text(gen: str | None, lang: str) -> str | None:
    if gen not in VENDOR:
        return None
    years = round(VENDOR[gen].claim_days / 365)
    return f"{years}{NB}{'Jahre' if lang == 'de' else 'years'}"


def _count(n: float, one: str, many: str) -> str:
    n = math.ceil(n)
    return f"{n}{NB}{one if n == 1 else many}"


def at_least_date(est: Estimate, days: float, lang: str) -> str:
    at = est.date_at(days)
    if days < SHORT_DAYS:
        return day_text(at, lang, weekday=True)
    if days < DAY_DATE_DAYS:
        return _year(at, est.now, day_text(at, lang))
    return _year(at, est.now, when(when_floor(at), lang))


def headline(est: Estimate, lang: str = "de", gen: str | None = None) -> str:
    """The forecast sentence for the frame detail and the overview caption."""
    de = lang == "de"
    cap = _cap_text(gen, lang)
    if est.status in (Status.ESTIMATE, Status.LOWER_BOUND) and est.capped_low and cap:
        return (
            f"Reicht bis zu {cap}, mehr nennt SwitchBot nicht."
            if de
            else f"Lasts up to {cap}, the most SwitchBot states."
        )
    if est.status is Status.ESTIMATE and est.capped and cap:
        at = at_least_date(est, est.days_low, lang)
        if de:
            return f"Reicht mindestens bis {at}. Mehr als {cap} nennt SwitchBot nicht."
        return f"Lasts at least until {at}. SwitchBot states no more than {cap}."
    if est.status is Status.ESTIMATE:
        rng = span(est.days_low, est.days_high, lang)
        if est.days_low < SHORT_DAYS:
            at = day_text(est.date_at(est.days), lang, weekday=True)
            return (
                f"Reicht noch {rng}, etwa bis {at}."
                if de
                else f"Lasts {rng} more, until about {at}."
            )
        at = _year(est.date_at(est.days), est.now, when(est.date_at(est.days), lang))
        return f"Reicht etwa bis {at}, {rng}." if de else f"Lasts until about {at}, {rng}."
    if est.status is Status.LOWER_BOUND:
        at = at_least_date(est, est.days_low, lang)
        return f"Reicht mindestens bis {at}." if de else f"Lasts at least until {at}."
    if est.status is Status.RISING:
        t = est.rising_since
        if de:
            return (
                f"Akkustand steigt seit {t:%H:%M}{NB}Uhr, von {est.rising_from}{NB}% auf {est.level}{NB}%. "
                "Die Prognose beginnt neu, sobald er wieder sinkt."
            )
        return (
            f"Level rising since {t:%H:%M}, from {est.rising_from}{NB}% to {est.level}{NB}%. "
            "The forecast starts over once it falls again."
        )
    if est.status is Status.COLLECTING:
        parts = []
        if est.missing_days > 0:
            parts.append(
                _count(est.missing_days, "Tag", "Tage")
                if de
                else _count(est.missing_days, "day", "days")
            )
        if est.missing_points > 0:
            parts.append(
                _count(est.missing_points, "Prozentpunkt Verbrauch", "Prozentpunkte Verbrauch")
                if de
                else _count(
                    est.missing_points, "percentage point of use", "percentage points of use"
                )
            )
        missing = (" und " if de else " and ").join(parts)
        text = (
            f"Noch zu wenig Daten für eine Prognose. Es fehlen noch {missing}."
            if de
            else f"Not enough data for a forecast yet. Still missing {missing}."
        )
        # The drop gate can take weeks on a slow frame; the lower bound has a date.
        if est.bound_from is not None and (est.missing_days == 0 or gen == "gen2"):
            day = _year(est.bound_from, est.now, day_text(est.bound_from, lang))
            text += (
                f" Eine erste Untergrenze gibt es frühestens am {day}."
                if de
                else f" A first lower bound comes on {day} at the earliest."
            )
        return text
    if est.status is Status.NOT_DRAINING:
        d = math.floor(est.window_days)
        if de:
            return f"Seit {d}{NB}Tagen kein messbarer Verbrauch. Darum gibt es noch keine Prognose."
        return f"No measurable use for {d}{NB}days, so there is no forecast yet."
    if est.status is Status.STALE:
        d = math.floor(est.stale_days)
        text = (
            f"Seit {d}{NB}Tagen kein neuer Akkuwert. Die Prognose ruht, bis der Rahmen sich wieder meldet."
            if de
            else f"No new battery reading for {d}{NB}days. The forecast waits until the frame reports again."
        )
        if est.days_low is not None:
            at = at_least_date(est, est.days_low, lang)
            text += (
                f" Nach dem letzten Wert reicht er mindestens bis {at}."
                if de
                else f" By the last reading it lasts at least until {at}."
            )
        return text
    if de:
        return "Noch kein Akkuwert. Die Prognose beginnt mit der ersten Abfrage."
    return "No battery reading yet. The forecast starts with the first status poll."


def short(est: Estimate, lang: str = "de", gen: str | None = None) -> str:
    """The few words next to the percentage on the frame card."""
    de = lang == "de"
    if (
        est.status in (Status.ESTIMATE, Status.LOWER_BOUND)
        and est.capped_low
        and _cap_text(gen, lang)
    ):
        return f"bis zu {_cap_text(gen, lang)}" if de else f"up to {_cap_text(gen, lang)}"
    if est.status is Status.ESTIMATE:
        rng = (
            span(est.days_low, None, lang)
            if est.capped
            else span(est.days_low, est.days_high, lang)
        )
        return f"noch {rng}" if de else f"{rng} left"
    if est.status is Status.LOWER_BOUND:
        rng = span(est.days_low, None, lang)
        return f"noch {rng}" if de else f"{rng} left"
    return {
        Status.COLLECTING: ("Prognose folgt", "forecast coming"),
        Status.RISING: ("Akkustand steigt", "level rising"),
        Status.NOT_DRAINING: ("kein Verbrauch", "no use"),
        Status.STALE: ("kein neuer Wert", "no new reading"),
        Status.NO_HISTORY: ("noch kein Wert", "no reading yet"),
    }[est.status][0 if de else 1]


def charge_note(est: Estimate, lang: str = "de") -> str | None:
    """What was seen of the last charge. Inferred from the level only, never claimed as charging."""
    if est.last_charge is None or est.charge_from is None or est.charge_to is None:
        return None
    day = day_text(est.last_charge, lang)
    if lang == "de":
        return f"Am {day} stieg der Akkustand von {est.charge_from}{NB}% auf {est.charge_to}{NB}%."
    return f"On {day} the level rose from {est.charge_from}{NB}% to {est.charge_to}{NB}%."


def basis(est: Estimate, lang: str = "de") -> str | None:
    """The small print: what the number rests on and what it assumes."""
    if est.status not in (Status.ESTIMATE, Status.LOWER_BOUND):
        return None
    de = lang == "de"
    d = math.floor(est.window_days)
    days = _count(d, "Tag", "Tagen") if de else _count(d, "day", "days")
    if est.last_charge is not None:
        since = (
            f"seit dem Laden am {day_text(est.last_charge, lang)}"
            if de
            else f"since the charge on {day_text(est.last_charge, lang)}"
        )
    else:
        since = "Verlauf" if de else "of history"
    if de:
        used = _count(est.drop_points, "Prozentpunkt", "Prozentpunkte")
        out = [
            f"Schätzung aus {days} {since}, {used} Verbrauch. Gerechnet mit gleichmäßigem Verbrauch."
        ]
    else:
        used = _count(est.drop_points, "percentage point", "percentage points")
        out = [f"Estimate from {days} {since}, {used} used. Assumes an even drain."]
    if est.reason is Reason.FEW_POINTS:
        n = MIN_DROP_STEPS * est.step
        out.append(
            f"Für eine Spanne braucht es {n}{NB}Prozentpunkte."
            if de
            else f"A range needs {n}{NB}percentage points."
        )
    elif est.reason is Reason.WIDE_RANGE:
        out.append(
            "Mehr lässt sich noch nicht sagen, die Spanne wäre zu weit."
            if de
            else "No more can be said yet, the range would be too wide."
        )
    elif est.reason is Reason.SCHEDULE_CHANGED:
        out.append(
            "Die Diashow wechselt jetzt anders oft als bisher. Darum steht hier nur die vorsichtige Grenze."
            if de
            else "The slideshow now changes at a different pace than before, so only the cautious end is shown."
        )
    if est.step > 1:
        out.append(
            f"Der Rahmen meldet den Akku in Schritten von {est.step}{NB}%."
            if de
            else f"The frame reports the battery in steps of {est.step}{NB}%."
        )
    if est.capped or est.capped_low:
        out.append("Begrenzt auf die Herstellerangabe." if de else "Capped at the vendor figure.")
    return " ".join(out)


def what_if_text(w: WhatIf, lang: str = "de") -> str:
    """'2 bis 4 Monate' or 'mindestens 3 Wochen' for one candidate schedule."""
    return span(w.days_low, w.days_high, lang)
