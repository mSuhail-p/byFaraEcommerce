"""Inventory the private catalogue and export only explicitly curated photography."""

import argparse
import io
import json
import re
from pathlib import Path

import pymupdf
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
IMAGE_ROOT = ROOT / "public" / "images"
PRIVATE = ROOT / "private"
CURATION = Path(__file__).with_name("curation.json")
MODEL_LABEL = re.compile(r"\bModel\s+No\b", re.I)
MODEL_NUMBER = re.compile(r"\d+(?:\s*-\s*\d+)?")
PRICE = re.compile(r"A\s*E\s*D(?:\s*DOZEN\s+PRICE\s*-?)?\s*[:\-]?\s*(\d+(?:[.,]\d+)?)", re.I)
REVERSED_PRICE = re.compile(r"(\d+(?:[.,]\d+)?)\s+A\s*E\s*D", re.I)
SIZE_LABEL = re.compile(r"\bsize\s*[:;]\s*|\battribute si\b", re.I)
SIZE = re.compile(r"\b(?:FREE\s*SIZE|[2-7]XL|X{1,5}L|[SML])\b", re.I)


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def text_rows(page):
    rows = []
    for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)["blocks"]:
        for line in block["lines"]:
            x, y, _, bottom = line["bbox"]
            text = "".join(span["text"] for span in line["spans"]).strip()
            if text:
                rows.append((x, (y + bottom) / 2, text))
    groups = []
    for x, y, text in sorted(rows, key=lambda row: row[1]):
        if not groups or y - groups[-1][0] > 6:
            groups.append((y, []))
        groups[-1][1].append((x, text))
    return [(y, " ".join(text for _, text in sorted(parts))) for y, parts in groups]


def page_records(page, placements):
    rows = text_rows(page)
    anchors = []
    for y, text in rows:
        if MODEL_LABEL.search(text) and (not anchors or y - anchors[-1] > 15):
            anchors.append(y)

    records = []
    for index, anchor in enumerate(anchors):
        next_anchor = anchors[index + 1] if index + 1 < len(anchors) else page.rect.height
        block = [(y, text) for y, text in rows if anchor - 12 <= y < min(next_anchor - 12, anchor + 150)]
        text = "\n".join(item for _, item in block)
        ascii_text = re.sub(r"[^\x00-\x7f]", "", text)
        flat_text = ascii_text.replace("\n", " ")
        price = PRICE.search(flat_text) or REVERSED_PRICE.search(flat_text)
        model_rows = flat_text[:price.start()] if price else flat_text
        model_rows = re.sub(r"(?<=\d)\s*#\s*(?=-\s*\d)", "", model_rows)
        reversed_model = re.search(r"(\d+)\s*#\s*(\d+)\s*-(?!\s*\d)", model_rows)
        split_model = re.search(r"-\s*(\d+)\s+(\d+)\s*#", model_rows)
        models = MODEL_NUMBER.findall(model_rows)
        if reversed_model or split_model:
            match = reversed_model or split_model
            number = f"{match[2]}-{match[1]}"
        else:
            model = next((value for value in models if "-" in value), models[0] if models else None)
            number = re.sub(r"\s+", "", model) if model else None
        size_text = SIZE_LABEL.split(text)[-1] if SIZE_LABEL.search(text) else ""
        sizes = list(dict.fromkeys("Free size" if hit.upper().startswith("FREE") else hit.upper() for hit in SIZE.findall(size_text)))
        records.append({
            "recordId": f"{page.number + 1}:{index + 1}",
            "model": number,
            "labelY": round(anchor, 2),
            "sizes": sizes,
            "catalogueColourText": next((line.partition(":")[2].strip() for line in text.splitlines() if line.lower().startswith("color:")), None),
            "wholesalePrice": {"amount": float(price[1].replace(",", ".")), "currency": "AED", "unit": "dozen"} if price else None,
            "sourceText": text,
            # A geometric candidate list for review. Published pairings use the curated xrefs.
            "candidateImageXrefs": [
                image["xref"] for image in placements
                if min(image["bbox"][3], next_anchor) > max(image["bbox"][1], anchor)
            ],
        })
    return records


def inventory(document):
    pages = []
    for page in document:
        placements = [
            {
                "xref": info["xref"],
                "bbox": [round(value, 2) for value in info["bbox"]],
                "width": info["width"],
                "height": info["height"],
            }
            for info in page.get_image_info(xrefs=True)
        ]
        pages.append({
            "page": page.number + 1,
            "width": page.rect.width,
            "height": page.rect.height,
            "placements": placements,
            "records": page_records(page, placements),
            "rawText": page.get_text(),
        })
    return pages


def read_image(document, xref):
    extracted = document.extract_image(xref)
    if not extracted:
        raise ValueError(f"Missing embedded image {xref}")
    with Image.open(io.BytesIO(extracted["image"])) as source:
        return ImageOps.exif_transpose(source).convert("RGB")


def save_webp(image, relative_path, bounds, quality):
    path = IMAGE_ROOT / relative_path
    path.parent.mkdir(parents=True, exist_ok=True)
    image.thumbnail(bounds, Image.Resampling.LANCZOS)
    image.save(path, "WEBP", quality=quality, method=6)
    return {"src": f"/images/{relative_path}", "width": image.width, "height": image.height}


def get_record(pages, source):
    page = pages[source["page"] - 1]
    matches = [record for record in page["records"] if record["model"] == source["model"]]
    if len(matches) != 1:
        raise ValueError(f"Expected one model {source['model']} on page {source['page']}, found {len(matches)}")
    return page, matches[0]


def export_products(document, pages, entries):
    products = []
    for entry in entries:
        source = entry["source"]
        page, record = get_record(pages, source)
        if not record["sizes"] or not record["wholesalePrice"]:
            raise ValueError(f"Incomplete source record for model {source['model']}")
        xrefs = {image["xref"] for image in page["placements"]}
        photos = []
        for index, photo in enumerate(entry["photos"], 1):
            xref = photo["xref"]
            if xref not in xrefs or xref not in record["candidateImageXrefs"]:
                raise ValueError(f"Embedded image {xref} falls outside the source record for {source['model']}")
            image = read_image(document, xref)
            media = save_webp(image, f"products/{entry['slug']}-{index}.webp", (1450, 1650), 88)
            photos.append({**media, "alt": photo["alt"], **({"position": photo["position"]} if "position" in photo else {})})
        record["verifiedProduct"] = {"slug": entry["slug"], "xrefs": [photo["xref"] for photo in entry["photos"]]}
        product = {
            key: entry[key]
            for key in ("slug", "name", "collection", "description", "colours", "coverPhotoIndex")
            if key in entry
        }
        if not 0 <= product.get("coverPhotoIndex", 0) < len(photos):
            raise ValueError(f"Cover photo is outside the gallery for model {source['model']}")
        products.append({**product, "model": record["model"], "sizes": record["sizes"], "photos": photos})
    return products


def export_logo(path):
    with Image.open(path) as source:
        logo = source.convert("RGBA")
    alpha = logo.getchannel("A")
    bounds = alpha.point(lambda value: 255 if value > 18 else 0).getbbox()
    if bounds is None:
        raise ValueError("Logo is empty")
    logo = logo.crop(bounds)
    save_webp(logo.copy(), "brand/logo.webp", (540, 340), 96)
    monogram = logo.crop((0, 0, logo.width, round(logo.height * 0.57)))
    monogram = monogram.crop(monogram.getchannel("A").point(lambda value: 255 if value > 18 else 0).getbbox())
    monogram.thumbnail((52, 52), Image.Resampling.LANCZOS)
    icon = Image.new("RGBA", (64, 64), "#f7eee4")
    icon.alpha_composite(monogram, ((64 - monogram.width) // 2, (64 - monogram.height) // 2))
    icon.save(ROOT / "src" / "app" / "icon.png")


def contact_sheet(document, entries):
    column_count = 5
    width, height = 192, 250
    choices = [(entry["source"]["model"], photo) for entry in entries for photo in entry["photos"]]
    for start in range(0, len(choices), 20):
        subset = choices[start:start + 20]
        rows = (len(subset) + column_count - 1) // column_count
        sheet = Image.new("RGB", (width * column_count, height * rows), "#eee8e0")
        draw = ImageDraw.Draw(sheet)
        for index, (model, photo) in enumerate(subset):
            image = read_image(document, photo["xref"])
            image.thumbnail((width - 12, height - 26))
            x, y = (index % column_count) * width, (index // column_count) * height
            sheet.paste(image, (x + (width - image.width) // 2, y + 21))
            draw.text((x + 8, y + 4), f"{model} / image {photo['xref']}", fill="#39261f")
        sheet.save(PRIVATE / f"selected-photos-{start // 20 + 1}.jpg", quality=87)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("logo", type=Path, nargs="?")
    parser.add_argument("--inventory-only", action="store_true")
    parser.add_argument("--contact-sheets", action="store_true")
    args = parser.parse_args()
    if not args.inventory_only and not args.logo:
        parser.error("a logo file is required for the public export")

    with pymupdf.open(args.pdf) as document:
        pages = inventory(document)
        if not args.inventory_only:
            entries = json.loads(CURATION.read_text(encoding="utf-8"))
            products = export_products(document, pages, entries)
            export_logo(args.logo)
            write_json(ROOT / "src" / "data" / "products.json", products)
            if args.contact_sheets:
                PRIVATE.mkdir(exist_ok=True)
                contact_sheet(document, entries)
        write_json(PRIVATE / "catalogue-source.json", {"pages": pages})
    records = [record for page in pages for record in page["records"]]
    print(f"Indexed {len(pages)} pages, {len(records)} records and {sum(len(p['placements']) for p in pages)} image placements.")
    print(f"Captured {sum(bool(r['wholesalePrice']) for r in records)} wholesale prices in private source data.")
    if not args.inventory_only:
        print(f"Exported {len(products)} products and {sum(len(product['photos']) for product in products)} photographs.")


if __name__ == "__main__":
    main()
