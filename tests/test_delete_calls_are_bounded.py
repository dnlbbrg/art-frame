"""No code of the package can clear a whole frame: not by function, not by flag."""

from __future__ import annotations

import ast
from pathlib import Path

PACKAGE = Path(__file__).parents[1] / "custom_components" / "artframe_studio"
CLEAR_EVERYTHING = 9600 + 24
FUNCTIONS = {"FUNC_WAKE": 9609, "FUNC_RELEASE_GEN1": 9601, "FUNC_RELEASE_GEN2": 9625}


def _trees() -> list[tuple[Path, str, ast.Module]]:
    paths = sorted(PACKAGE.rglob("*.py"))
    assert paths
    texts = [(p, p.read_text(encoding="utf-8")) for p in paths]
    return [(p, text, ast.parse(text)) for p, text in texts]


def test_the_function_that_clears_a_frame_is_nowhere() -> None:
    for path, text, _tree in _trees():
        assert str(CLEAR_EVERYTHING) not in text, path


def test_delete_all_is_always_the_literal_false() -> None:
    seen = 0
    for path, text, tree in _trees():
        values = [
            value
            for node in ast.walk(tree)
            if isinstance(node, ast.Dict)
            for key, value in zip(node.keys, node.values, strict=True)
            if isinstance(key, ast.Constant) and key.value == "deleteAll"
        ]
        assert all(isinstance(v, ast.Constant) and v.value is False for v in values), path
        # Any other way to write the key would slip past the check above.
        assert text.count("deleteAll") == len(values), path
        seen += len(values)
    assert seen == 2


def test_only_the_known_functions_are_invoked() -> None:
    from custom_components.artframe_studio.api import app_frame  # noqa: PLC0415

    constants = {n: v for n, v in vars(app_frame).items() if n.startswith("FUNC_")}
    assert constants == FUNCTIONS
    tree = ast.parse(Path(app_frame.__file__).read_text(encoding="utf-8"))
    invoked = [
        node.args[1]
        for node in ast.walk(tree)
        if isinstance(node, ast.Call) and ast.unparse(node.func) == "self._invoke"
    ]
    assert sorted(ast.unparse(a) for a in invoked) == sorted(FUNCTIONS)
