"""Export the approved card crops using the existing, uncropped WebP photos."""

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "data"
PUBLIC = ROOT / "public"


def main():
    products = {
        product["slug"]: product
        for product in json.loads((DATA / "products.json").read_text(encoding="utf-8"))
    }
    framing = json.loads((DATA / "card-framing.json").read_text(encoding="utf-8"))
    destination = PUBLIC / "images" / "thumbnails"
    destination.mkdir(parents=True, exist_ok=True)

    for slug, frame in framing.items():
        photos = products[slug]["photos"]
        index = frame["photoIndex"]
        if not 0 <= index < len(photos):
            raise ValueError(f"Invalid thumbnail photo selection for {slug}")
        if "crop" not in frame:
            continue

        crop = frame["crop"]
        x, y, width, height = (crop[key] for key in ("x", "y", "width", "height"))
        source = PUBLIC / photos[index]["src"].removeprefix("/")
        with Image.open(source) as image:
            if not (
                0 <= x < x + width <= image.width
                and 0 <= y < y + height <= image.height
                and 4 * width == 3 * height
            ):
                raise ValueError(f"Invalid 3:4 crop for {slug}")
            image.crop((x, y, x + width, y + height)).save(
                destination / f"{slug}.webp", "WEBP", quality=90, method=6
            )


if __name__ == "__main__":
    main()
