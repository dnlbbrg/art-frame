"""Run one seeded share of a hypothesis state machine, so the walks split across test cases."""

from __future__ import annotations

from typing import Any

from hypothesis import seed as fix_seed, settings
from hypothesis.stateful import RuleBasedStateMachine, get_state_machine_test


def run_machine_share(
    machine: type[RuleBasedStateMachine], share: int, **machine_settings: Any
) -> None:
    """Run ``machine`` with its own fixed seed: the same share always walks the same rules.

    The seed replaces ``derandomize`` (which seeds from the source, so all shares would walk
    alike). shortcut: ``get_state_machine_test`` is not in hypothesis' documented API, only the
    one-shot ``run_state_machine_as_test`` is; drop this when hypothesis can seed that one.
    """
    walk = get_state_machine_test(
        machine,
        settings=settings(derandomize=False, database=None, **machine_settings),
        _flaky_state={"selecting_rule": False},
    )
    fix_seed(share)(walk)()
