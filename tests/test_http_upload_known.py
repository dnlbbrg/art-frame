"""Tests for what the upload answer says about a picture the library already held."""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from tests.panel_support import (
    FakeRuntime,
    form,
    panel_rt,  # noqa: F401
    png,
)

BASE = "/api/artframe_studio"


async def test_upload_of_a_known_picture_says_so_and_names_the_album(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    """The same bytes again join the album without a copy; the answer tells whether it was there."""
    trip = await rt.library.create_album("Trip")
    other = await rt.library.create_album("Other")
    client = await hass_client()

    async def send(album_id: str | None) -> dict:
        url = f"{BASE}/upload" + (f"?album={album_id}" if album_id else "")
        return (await (await client.post(url, data=form(png((5, 6, 7))))).json())["images"][0]

    first = await send(trip.id)
    assert "existing" not in first
    assert "was_in_album" not in first
    again = await send(trip.id)
    assert (again["id"], again["existing"], again["was_in_album"]) == (first["id"], True, True)
    elsewhere = await send(other.id)
    assert (elsewhere["id"], elsewhere["existing"], elsewhere["was_in_album"]) == (
        first["id"],
        True,
        False,
    )
    assert sorted(elsewhere["albums"]) == sorted([trip.id, other.id])
    library = await send(None)
    assert (library["existing"], library["was_in_album"]) == (True, False)


async def test_upload_of_a_trashed_picture_counts_as_new(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    """A picture from the trash comes back like a new one: nothing says it was in the library."""
    client = await hass_client()
    first = (await (await client.post(f"{BASE}/upload", data=form(png((9, 9, 9))))).json())[
        "images"
    ][0]
    await rt.library.trash(first["id"])
    back = (await (await client.post(f"{BASE}/upload", data=form(png((9, 9, 9))))).json())[
        "images"
    ][0]
    assert back["id"] == first["id"]
    assert "existing" not in back
