"""The library pictures of the check: made up, uploaded, and read back with their edits."""

from __future__ import annotations

import hashlib
import io
import random
from typing import Any

import aiohttp
from ha_client import DOMAIN, HA, Socket
from PIL import Image
from report import check


def jpeg(seed: int, size: tuple[int, int] = (1600, 1200)) -> bytes:
    """Return a small, distinct, deterministic picture (landscape by default)."""
    rng = random.Random(seed)
    colour = tuple(rng.randrange(40, 215) for _ in range(3))
    image = Image.linear_gradient("L").resize(size).convert("RGB")
    image = Image.blend(image, Image.new("RGB", image.size, colour), 0.55)
    out = io.BytesIO()
    image.save(out, "JPEG", quality=88)
    return out.getvalue()


async def upload(session: aiohttp.ClientSession, access_token: str, name: str, data: bytes) -> str:
    """Add a picture to the library through the upload endpoint and return its id."""
    form = aiohttp.FormData()
    form.add_field("file", data, filename=f"{name}.jpg", content_type="image/jpeg")
    headers = {"Authorization": f"Bearer {access_token}"}
    async with session.post(f"{HA}/api/{DOMAIN}/upload", data=form, headers=headers) as reply:
        body = await reply.json()
    if reply.status != 200 or not body["images"]:
        raise RuntimeError(f"upload of {name} failed: {reply.status} {body}")
    return str(body["images"][0]["id"])


async def image_hashes(
    session: aiohttp.ClientSession, access_token: str, ids: list[str]
) -> dict[str, str]:
    """Return the sha256 of the original of each library picture."""
    headers = {"Authorization": f"Bearer {access_token}"}
    hashes = {}
    for image_id in ids:
        async with session.get(
            f"{HA}/api/{DOMAIN}/image/{image_id}/original", headers=headers
        ) as r:
            check(r.status == 200, f"the original of library picture {image_id[:8]} is served")
            hashes[image_id] = hashlib.sha256(await r.read()).hexdigest()
    return hashes


PICTURE_FIELDS = (
    "sha256", "title", "description", "albums", "tags", "protected", "width", "height", "focal",
    "adjustments", "source",
)  # fmt: skip


async def pictures(ws: Socket) -> dict[str, Any]:
    """Return every library picture, trashed ones too, with what a person typed or edited."""
    found: dict[str, Any] = {}
    for view in ("all", "trash"):
        for image in (await ws.call(f"{DOMAIN}/library/list", view=view, limit=100))["images"]:
            edit = (await ws.call(f"{DOMAIN}/library/get_edit", image_id=image["id"]))["recipe"]
            found[image["id"]] = {k: image.get(k) for k in PICTURE_FIELDS} | {
                "view": view,
                "trashed": bool(image.get("trashed_at")),
                "recipe": {k: edit[k] for k in ("geometry", "tone", "crops", "finish")}
                if edit
                else None,
            }
    return found
