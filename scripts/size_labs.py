# ruff: noqa: D103, D401, E501, ASYNC240 (a lab script run by hand in a container, not integration code)
"""Memory and disk size labs for the image pipeline. Runs inside a throwaway container, never on the host.

Peak RAM (`l5`) of the intake and variant pipeline (one image per worker, `--workers` in flight at once, the way
the panel uploads `UPLOAD_PARALLEL` files in parallel). Wrap it in `/usr/bin/time -v` for the peak:

    python scripts/size_labs.py gen /tmp/fx
    /usr/bin/time -v python scripts/size_labs.py l5 /tmp/fx/jpeg-80mp.jpg --workers 3

Real bytes (`l6`) on disk per image through `Library.add` and `Library.usage()`:

    python scripts/size_labs.py l6 /tmp/lib --count 200

`scripts/run-size-labs.sh` runs all of it in `docker run --rm --memory 1g`. The repository is mounted read-only
at /work. Home Assistant is replaced by a stub that only runs executor jobs, and the library index store is
replaced by an in-memory one, so the numbers are the pipeline's and not Home Assistant's.
"""

from __future__ import annotations

import argparse
import asyncio
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import resource
import sys
import time
from typing import Any

import numpy as np
from PIL import Image

sys.path.insert(0, "/work")


def _photo_like(width: int, height: int, seed: int) -> np.ndarray:
    """A smooth random field plus fine noise: compresses roughly like a photograph, unlike pure noise."""
    rng = np.random.default_rng(seed)
    coarse = rng.integers(0, 256, (height // 64 + 1, width // 64 + 1, 3), dtype=np.uint8)
    image = np.asarray(
        Image.fromarray(coarse).resize((width, height), Image.Resampling.BICUBIC), dtype=np.int16
    )
    image += rng.integers(-12, 13, (height, width, 3), dtype=np.int16)
    return np.clip(image, 0, 255).astype(np.uint8)


def _gradient(width: int, height: int) -> np.ndarray:
    """Compresses well, so an 80 MP PNG stays under the 40 MB intake limit and reaches the decoder."""
    row = (np.arange(width, dtype=np.uint32) % 256).astype(np.uint8)
    column = (np.arange(height, dtype=np.uint32) // 8 % 256).astype(np.uint8)
    plane = (row[None, :] // 2 + column[:, None] // 2).astype(np.uint8)
    return np.stack([plane, plane[::-1], plane], axis=-1)


def gen(directory: Path) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    # typical phone and camera pictures
    Image.fromarray(_photo_like(6000, 4000, 3)).save(
        directory / "jpeg-24mp.jpg", "JPEG", quality=85
    )
    Image.fromarray(_photo_like(8000, 6000, 4)).save(
        directory / "jpeg-48mp.jpg", "JPEG", quality=85
    )
    # 80 MP is exactly MAX_UPLOAD_PIXELS: the largest picture the intake accepts without scaling
    Image.fromarray(_photo_like(10000, 8000, 1)).save(
        directory / "jpeg-80mp.jpg", "JPEG", quality=85
    )
    Image.fromarray(_gradient(10000, 8000)).save(
        directory / "png-80mp.png", "PNG", compress_level=6
    )
    # above the limit: the JPEG is scaled by draft decoding, the PNG is refused
    Image.fromarray(_photo_like(12000, 9000, 2)).save(
        directory / "jpeg-108mp.jpg", "JPEG", quality=85
    )
    for path in sorted(directory.iterdir()):
        print(f"{path.name}\t{path.stat().st_size} bytes")


def _one_request(data: bytes) -> dict[str, Any]:
    from custom_components.artframe_studio.imaging import fit_intake  # noqa: PLC0415
    from custom_components.artframe_studio.imaging_variant import prepare_variant  # noqa: PLC0415

    started = time.perf_counter()
    stored, _ = fit_intake(data)
    after_intake = time.perf_counter()
    variant = prepare_variant(stored, (1200, 1600), 0, (0.5, 0.5), "cover", "#000000", 0.0, {})
    return {
        "intake_s": round(after_intake - started, 2),
        "variant_s": round(time.perf_counter() - after_intake, 2),
        "stored_bytes": len(stored),
        "variant_bytes": len(variant),
    }


def l5(path: Path, workers: int) -> None:
    from custom_components.artframe_studio.imaging import InvalidImageError  # noqa: PLC0415

    data = path.read_bytes()
    baseline_mb = round(
        resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
    )  # interpreter, Pillow, the package

    def run() -> dict[str, Any]:
        try:
            return _one_request(data)
        except InvalidImageError as err:
            return {"refused": err.code}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(lambda _: run(), range(workers)))
    peak_kb = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss  # kilobytes on Linux
    print(
        json.dumps(
            {
                "file": path.name,
                "bytes": len(data),
                "workers": workers,
                "results": results,
                "baseline_mb": baseline_mb,
                "ru_maxrss_mb": round(peak_kb / 1024),
            }
        )
    )


class _Hass:
    """The one part of Home Assistant the library uses here: executor jobs."""

    async def async_add_executor_job(self, func: Any, *args: Any) -> Any:
        return await asyncio.get_running_loop().run_in_executor(None, func, *args)


class _MemoryStore:
    def __init__(self, *_: Any, **__: Any) -> None:
        self.data: Any = None

    async def async_load(self) -> Any:
        return self.data

    async def async_save(self, data: Any) -> None:
        self.data = data


async def l6(root: Path, count: int) -> None:
    from custom_components.artframe_studio import library as library_module  # noqa: PLC0415
    from custom_components.artframe_studio.imaging_variant import prepare_variant  # noqa: PLC0415

    async def no_check(_self: Any) -> None:
        """check_storage raises Repairs issues, which need a running Home Assistant."""

    library_module.Store = _MemoryStore  # type: ignore[misc,assignment]
    library_module.Library.check_storage = no_check  # type: ignore[method-assign]
    library = library_module.Library(_Hass(), root)  # type: ignore[arg-type]
    await library.load()
    originals = 0
    variants: list[int] = []
    started = time.perf_counter()
    for index in range(count):
        out = Path("/tmp/l6.jpg")
        Image.fromarray(_photo_like(4000, 3000, 1000 + index)).save(out, "JPEG", quality=88)
        data = out.read_bytes()
        originals += len(data)
        await library.add(data, title=f"synthetic {index}", source="upload")
        if index % 10 == 0:
            variants.append(
                len(prepare_variant(data, (1200, 1600), 0, (0.5, 0.5), "cover", "#000000", 0.0, {}))
            )
    usage = await library.usage()
    per_image = {kind: round(total / count) for kind, total in usage.items()}
    print(
        json.dumps(
            {
                "images": count,
                "seconds": round(time.perf_counter() - started),
                "megapixels_each": 12,
                "input_bytes_total": originals,
                "usage_bytes": usage,
                "usage_total_bytes": sum(usage.values()),
                "per_image_bytes": per_image,
                "per_image_total_bytes": round(sum(usage.values()) / count),
                "variant_bytes_sampled": variants,
                "variant_bytes_mean": round(sum(variants) / len(variants)),
            }
        )
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="lab", required=True)
    sub.add_parser("gen").add_argument("directory", type=Path)
    p5 = sub.add_parser("l5")
    p5.add_argument("file", type=Path)
    p5.add_argument("--workers", type=int, default=1)
    p6 = sub.add_parser("l6")
    p6.add_argument("root", type=Path)
    p6.add_argument("--count", type=int, default=200)
    args = parser.parse_args()
    if args.lab == "gen":
        gen(args.directory)
    elif args.lab == "l5":
        l5(args.file, args.workers)
    else:
        asyncio.run(l6(args.root, args.count))


if __name__ == "__main__":
    main()
