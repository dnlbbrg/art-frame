"""JSON round trip mixin for the shared data model dataclasses."""

from __future__ import annotations

from dataclasses import fields
from datetime import datetime
from enum import StrEnum
import types
from typing import Any, Literal, Self, get_args, get_origin, get_type_hints


def _encode(value: Any) -> Any:
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, StrEnum):
        return value.value
    if isinstance(value, tuple):
        return [_encode(v) for v in value]
    if isinstance(value, list):
        return [_encode(v) for v in value]
    if isinstance(value, dict):
        return {(_encode(k)): _encode(v) for k, v in value.items()}
    if hasattr(value, "to_dict"):
        return value.to_dict()
    return value


def _decode(tp: Any, value: Any) -> Any:
    if value is None:
        return None
    origin = get_origin(tp)
    if origin in (types.UnionType,) or str(origin) == "typing.Union":
        args = [a for a in get_args(tp) if a is not type(None)]
        return _decode(args[0], value) if len(args) == 1 else value
    if origin is Literal:
        return value
    if origin is list:
        (inner,) = get_args(tp)
        return [_decode(inner, v) for v in value]
    if origin is tuple:
        targs = get_args(tp)
        if len(targs) == 2 and targs[1] is Ellipsis:
            return tuple(_decode(targs[0], v) for v in value)
        return tuple(_decode(a, v) for a, v in zip(targs, value, strict=True))
    if origin is dict:
        kt, vt = get_args(tp)
        return {_decode(kt, k): _decode(vt, v) for k, v in value.items()}
    if tp is datetime:
        return datetime.fromisoformat(value)
    if isinstance(tp, type) and issubclass(tp, StrEnum):
        return tp(value)
    if isinstance(tp, type) and hasattr(tp, "from_dict"):
        return tp.from_dict(value)
    return value


class Serializable:
    """Mixin: JSON-safe dict round trip for dataclasses."""

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-safe dict."""
        return {f.name: _encode(getattr(self, f.name)) for f in fields(self)}  # type: ignore[arg-type]

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Self:
        """Build an instance from to_dict output; unknown keys are ignored."""
        hints = get_type_hints(cls)
        kwargs = {
            f.name: _decode(hints[f.name], data[f.name])
            for f in fields(cls)  # type: ignore[arg-type]
            if f.name in data
        }
        return cls(**kwargs)
