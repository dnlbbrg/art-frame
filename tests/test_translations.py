"""Translations stay complete, in sync and free of dash punctuation."""

from __future__ import annotations

import json
from pathlib import Path
import re
from typing import Any

import yaml

BASE = Path(__file__).parent.parent / "custom_components" / "artframe_studio"


def _load(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text())


def _keys(tree: Any, prefix: str = "") -> set[str]:
    if isinstance(tree, dict):
        return {k for key, sub in tree.items() for k in _keys(sub, f"{prefix}{key}.")}
    return {prefix.rstrip(".")}


def _strings(tree: Any) -> list[str]:
    if isinstance(tree, dict):
        return [s for sub in tree.values() for s in _strings(sub)]
    return [tree] if isinstance(tree, str) else []


def test_en_de_and_strings_have_identical_keys() -> None:
    en = _load(BASE / "translations" / "en.json")
    de = _load(BASE / "translations" / "de.json")
    assert _keys(en) == _keys(de)
    assert en == _load(BASE / "strings.json")


def test_no_dash_punctuation_in_copy() -> None:
    for name in ("en", "de"):
        for text in _strings(_load(BASE / "translations" / f"{name}.json")):
            assert chr(0x2014) not in text and chr(0x2013) not in text, text


def test_german_uses_real_umlauts() -> None:
    texts = " ".join(_strings(_load(BASE / "translations" / "de.json")))
    assert any(ch in texts for ch in "äöüß")
    for ascii_form in ("fuer ", "ueber", "zurueck", "pruef", "loesch", "aendern"):
        assert ascii_form not in texts.lower()


def test_every_service_is_described_translated_and_iconed() -> None:
    described = yaml.safe_load((BASE / "services.yaml").read_text())
    translated = _load(BASE / "translations" / "en.json")["services"]
    icons = _load(BASE / "icons.json")["services"]
    assert set(described) == set(translated) == set(icons)
    for name, spec in described.items():
        fields = set(spec.get("fields", {}))
        assert fields == set(translated[name].get("fields", {})), name


# Placeholders the flows fill in (config_flow.py); any other {name} in flow copy is a typo.
FLOW_PLACEHOLDERS = {
    "token_help_url",
    "logs_url",
    "logger",
    "skew_minutes",
    "frame_list",
    "other_devices",
    "app_email",
    "album_list",
    "panel_url",
    "account",
    "daily_share",
    "known_frames",
}
FLOW_ERRORS = {
    "invalid_auth",
    "cannot_connect",
    "rate_limited",
    "account_limit",
    "clock_skew",
    "app_invalid_auth",
    "app_two_factor",
    "share_out_of_range",
    "app_cannot_connect",
    "app_incomplete",
    "missing_credentials",
    "reauth_app_two_factor",
    "reauth_app_cannot_connect",
    "unknown",
}


def test_flow_copy_uses_only_known_placeholders() -> None:
    for name in ("en", "de"):
        data = _load(BASE / "translations" / f"{name}.json")
        for text in _strings(data["config"]) + _strings(data["options"]):
            assert {
                p for p in re.findall(r"{(\w+)}", text) if not p.startswith("help_")
            } <= FLOW_PLACEHOLDERS, text


def test_every_flow_error_has_copy_with_a_remedy() -> None:
    for name in ("en", "de"):
        data = _load(BASE / "translations" / f"{name}.json")
        assert set(data["config"]["error"]) == FLOW_ERRORS
        assert set(data["options"]["error"]) <= FLOW_ERRORS
        for text in _strings(data["config"]["error"]) + _strings(data["options"]["error"]):
            # What happened, then what to do: at least two sentences.
            assert text.count(". ") + text.count(": ") >= 1, text


def test_german_copy_has_no_comma_next_to_und() -> None:
    for text in _strings(_load(BASE / "translations" / "de.json")):
        assert ", und " not in text and " und," not in text, text


def test_german_names_the_app_account_like_the_setup_does() -> None:
    # Setup says "App-Konto" and "SwitchBot-App"; repairs and services must not switch words.
    for text in _strings(_load(BASE / "translations" / "de.json")):
        assert "App Login" not in text and not re.search(r"SwitchBot App\b", text), text


def test_german_thousands_use_a_narrow_no_break_space() -> None:
    texts = " ".join(_strings(_load(BASE / "translations" / "de.json")["config"]))
    assert "10\u202f000" in texts
    assert not re.search(r"\d[ .]000", texts)


def test_english_thousands_match_the_filled_in_share() -> None:
    # The options menu fills the share with a narrow no-break space for every viewer, so the
    # English copy groups the same way instead of "10,000".
    texts = " ".join(_strings(_load(BASE / "translations" / "en.json")))
    assert "10\u202f000" in texts and "1\u202f000 and 9\u202f500" in texts
    assert not re.search(r"\d[ ,.]\d{3}", texts)


def test_ellipsis_never_wraps_onto_its_own_line() -> None:
    # The progress text is centred in a narrow box; a plain space let "…" wrap alone.
    for name in ("en", "de"):
        for text in _strings(_load(BASE / "translations" / f"{name}.json")):
            assert " …" not in text, text


def test_english_daily_share_copy_has_no_comma_splice() -> None:
    # "share" stays a noun: the rest goes to the SwitchBot integration and the app.
    en = _load(BASE / "translations" / "en.json")
    texts = [
        en["config"]["step"]["user"]["sections"]["advanced"]["data_description"]["daily_share"],
        en["options"]["step"]["daily_share"]["description"],
    ]
    for text in texts:
        assert "share the rest" not in text, text
        assert "The rest is left for the SwitchBot integration and the app." in text, text


def test_every_flow_field_explains_itself() -> None:
    # A first-time user reads what to enter under every field, in every form of every flow.
    for name in ("en", "de"):
        data = _load(BASE / "translations" / f"{name}.json")
        for flow in ("config", "options"):
            for step_id, step in data[flow]["step"].items():
                parts = [step, *step.get("sections", {}).values()]
                for part in parts:
                    fields = set(part.get("data", {}))
                    assert fields == set(part.get("data_description", {})), (name, flow, step_id)


def test_english_names_the_token_path_the_way_the_app_does() -> None:
    # The steps say Profile, Preferences, About; an error naming "Settings" sends people looking.
    en = _load(BASE / "translations" / "en.json")
    for text in _strings(en["config"]):
        if "About" in text:
            assert "Preferences" in text and "Settings" not in text, text
            assert "Developer options" not in text, text


def test_german_entity_and_repair_copy_uses_the_panel_glossary() -> None:
    # frontend/src/i18n/glossary.md: one word per concept in the panel and in Home Assistant.
    de = _load(BASE / "translations" / "de.json")
    texts = _strings({k: de[k] for k in ("entity", "issues", "selector", "services", "exceptions")})
    for text in texts:
        for word in ("Tagesbudget", "Kontingent", "Übertragung", "Ganzes Bild", "Warte auf"):
            assert word not in text, text
        # German compounds with a foreign first part take a hyphen.
        assert not re.search(r"Medienbrowser ID|https Adresse|Home Assistant Backup", text), text
    assert de["services"]["start_rotation"]["name"].startswith("Bildwechsel")


def test_every_enum_state_has_copy() -> None:
    from custom_components.artframe_studio.models import DeliveryPhase  # noqa: PLC0415

    for name in ("en", "de"):
        entity = _load(BASE / "translations" / f"{name}.json")["entity"]
        states = entity["sensor"]["delivery_state"]["state"]
        assert set(states) == {phase.value for phase in DeliveryPhase}, name
        assert all(states.values()), name


def test_show_temporarily_duration_states_its_limits() -> None:
    from custom_components.artframe_studio.const import MAX_TEMPORARY_SECONDS  # noqa: PLC0415

    assert MAX_TEMPORARY_SECONDS == 24 * 3600
    for name, words in (("en", ("10 seconds", "24 hours")), ("de", ("10 Sekunden", "24 Stunden"))):
        tree = _load(BASE / "translations" / f"{name}.json")
        text = tree["services"]["show_temporarily"]["fields"]["duration"]["description"]
        assert all(word in text for word in words), text


def test_wake_names_what_it_leaves_standing_in_both_languages() -> None:
    """Aufwecken ends holds only: weekly times and the nobody home pause both stay, said twice.

    Seen failing: the German text said "jede Ruhe" and named only the weekly times.
    """
    en = _load(BASE / "translations" / "en.json")["services"]["wake"]["description"]
    de = _load(BASE / "translations" / "de.json")["services"]["wake"]["description"]
    assert "sleep hold" in en and "nobody is home" in en
    assert "Ruhehalt" in de and "niemand zu Hause" in de
    assert "jede Ruhe" not in de
