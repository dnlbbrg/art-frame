"""Property test of the config flow credential handling."""

from __future__ import annotations

import hashlib

from hypothesis import HealthCheck, given, settings, strategies as st

from custom_components.artframe_studio.config_flow import _credentials, unique_id_for
from custom_components.artframe_studio.const import CONF_SECRET, CONF_TOKEN

CORE = st.text(
    alphabet=st.characters(min_codepoint=0x21, max_codepoint=0x7E), min_size=1, max_size=96
)
PAD = st.text(alphabet=" \t\n\r", max_size=4)


@settings(
    max_examples=200,
    deadline=None,
    derandomize=True,
    database=None,
    suppress_health_check=[HealthCheck.too_slow],
)
@given(token=CORE, secret=CORE, pads=st.tuples(PAD, PAD, PAD, PAD))
def test_credentials_are_stripped_and_hashed(
    token: str, secret: str, pads: tuple[str, str, str, str]
) -> None:
    stored = _credentials(
        {CONF_TOKEN: pads[0] + token + pads[1], CONF_SECRET: pads[2] + secret + pads[3]}
    )
    assert stored == {CONF_TOKEN: token, CONF_SECRET: secret}
    uid = unique_id_for(stored[CONF_TOKEN])
    assert uid == hashlib.sha256(token.encode()).hexdigest()[:16]
    assert len(uid) == 16 and set(uid) <= set("0123456789abcdef")
    # A token longer than the id can never be inside it; real tokens are 96 characters.
    if len(token) > 16:
        assert token not in uid
