"""Character System V2, workstream 4: tiny part-manifest fixtures for tests/character-asset-validate.test.ts.

Writes tests/fixtures/character/parts-good (a complete, valid 64x64 manifest: SVG layers plus WebP eyes with tint
masks) and parts-bad-images / parts-bad-manifest / parts-bad-lock (one broken thing per part). Grey test shapes
only: engineering fixtures, not art. Re-running rewrites them byte-for-byte the same.
Run: python3 -I scripts/character/make-part-fixtures.py
"""
import json
import os

from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tests", "fixtures", "character")
W = H = 64
STAGES = ["baby", "child", "teen", "adult", "middle", "old"]
SCHEMA = "heirloom.charparts/1.0"


def svg(path, shape):
    with open(path, "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{shape}</svg>\n')


def webp(path, size=(W, H), mode="RGBA", corners=False, haze=False):
    im = Image.new(mode, size, (0, 0, 0, 0) if mode == "RGBA" else (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.ellipse([size[0] * 0.3, size[1] * 0.35, size[0] * 0.7, size[1] * 0.55], fill=(90, 90, 90, 255) if mode == "RGBA" else (90, 90, 90))
    if corners:
        d.rectangle([0, 0, size[0] - 1, 4], fill=(120, 120, 120, 255))
    if haze:
        for y in range(0, size[1], 2):
            for x in range(0, size[0], 2):
                if im.getpixel((x, y))[3] == 0:
                    im.putpixel((x, y), (200, 200, 200, 5))
    im.save(path, "WEBP", lossless=True, exact=True)


def write(dirname, manifest):
    with open(os.path.join(ROOT, dirname, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
        f.write("\n")


def part(pid, slot, stages=STAGES, fits=None, tint=None, catalog=1, ext="svg", prefix=""):
    p = {"id": pid, "slot": slot, "catalog": catalog, "fits": fits or {}, "stages": stages, "files": {s: f"{prefix}{pid}-{s}.{ext}" for s in stages}, "status": "approved"}
    if tint:
        p["tint"] = tint
    return p


SHAPES = {
    "body": '<rect x="8" y="48" width="48" height="16" fill="#777"/>',
    "outfit": '<rect x="10" y="52" width="44" height="12" fill="#558"/>',
    "neck": '<rect x="27" y="40" width="10" height="12" fill="#a87"/>',
    "head": '<ellipse cx="32" cy="28" rx="14" ry="17" fill="#a87"/>',
    "ears": '<circle cx="18" cy="29" r="3" fill="#a87"/><circle cx="46" cy="29" r="3" fill="#a87"/>',
    "brows": '<rect x="23" y="21" width="7" height="2" fill="#333"/><rect x="34" y="21" width="7" height="2" fill="#333"/>',
    "nose": '<path d="M32 28 L30 34 L34 34 Z" fill="#865"/>',
    "mouth": '<rect x="27" y="38" width="10" height="2" fill="#733"/>',
    "hairFront": '<path d="M18 22 Q32 4 46 22 Z" fill="#432"/>',
    "facialHair": '<path d="M24 38 Q32 48 40 38 Z" fill="#432"/>',
}


def good():
    d = os.path.join(ROOT, "parts-good")
    os.makedirs(d, exist_ok=True)
    parts = []
    for slot, shape in SHAPES.items():
        if slot == "facialHair":
            continue
        pid = f"{slot}.plain.01"
        for s in STAGES:
            svg(os.path.join(d, f"{pid}-{s}.svg"), shape)
        parts.append(part(pid, slot, tint=["skin"] if slot in ("head", "neck", "ears") else ["hair"] if slot in ("hairFront", "brows") else None))
    # eyes: raster, two tint channels, so a mask per channel and stage
    for pid, fits in (("eyes.plain.01", {}), ("eyes.almond.01", {"eyeShape": ["almond"], "eyeColor": ["brown", "blue"]})):
        for s in STAGES:
            webp(os.path.join(d, f"{pid}-{s}.webp"))
            for ch in ("skin", "iris"):
                webp(os.path.join(d, f"{pid}-{s}.{ch}.webp"))
        parts.append(part(pid, "eyes", fits=fits, tint=["skin", "iris"], ext="webp"))
    adult = ["adult", "middle", "old"]
    for s in adult:
        svg(os.path.join(d, f"facialHair.beard.01-{s}.svg"), SHAPES["facialHair"])
    parts.append(part("facialHair.beard.01", "facialHair", stages=adult, fits={"gender": ["male"], "facialHair": ["beard"], "skin": [3, 4, 5]}))
    write("parts-good", {"schema": SCHEMA, "catalog": 1, "canvas": {"width": W, "height": H, "anchors": ["eyeL", "eyeR", "crown"]}, "parts": parts})


def bad_images():
    d = os.path.join(ROOT, "parts-bad-images")
    os.makedirs(d, exist_ok=True)
    one = ["adult"]
    cases = {
        "eyes.small.01": dict(size=(32, 32)),
        "eyes.opaque.01": dict(mode="RGB"),
        "eyes.corner.01": dict(corners=True),
        "eyes.haze.01": dict(haze=True),
    }
    parts = []
    for pid, kw in cases.items():
        webp(os.path.join(d, f"{pid}-adult.webp"), **kw)
        parts.append(part(pid, "eyes", stages=one, ext="webp"))
    # a file that is not there, a two-channel part without its masks, a file with the wrong name
    parts.append(part("eyes.missing.01", "eyes", stages=one, ext="webp"))
    webp(os.path.join(d, "eyes.nomask.01-adult.webp"))
    parts.append(part("eyes.nomask.01", "eyes", stages=one, ext="webp", tint=["skin", "iris"]))
    webp(os.path.join(d, "eyes_wrongname_adult.webp"))
    p = part("eyes.named.01", "eyes", stages=one, ext="webp")
    p["files"] = {"adult": "eyes_wrongname_adult.webp"}
    parts.append(p)
    write("parts-bad-images", {"schema": SCHEMA, "catalog": 1, "canvas": {"width": W, "height": H, "anchors": []}, "parts": parts})


def bad_manifest():
    d = os.path.join(ROOT, "parts-bad-manifest")
    os.makedirs(d, exist_ok=True)
    g = "../parts-good/"
    parts = [
        part("nose.plain.01", "nose", catalog=2, prefix=g),
        part("nose.plain.01", "nose", catalog=2, prefix=g),  # duplicate id
        part("mouth.plain.01", "nose", catalog=1, prefix=g),  # id says mouth, slot nose; catalog goes back down
        part("brows.plain.1", "brows", catalog=2, prefix=g),  # nn must be two digits
        part("eyes.almond.01", "eyes", catalog=2, ext="webp", prefix=g, tint=["skin", "iris"], fits={"eyeShape": [1], "lines": [2], "gender": ["other"], "frame": [4]}),
    ]
    write("parts-bad-manifest", {"schema": SCHEMA, "catalog": 3, "canvas": {"width": W, "height": H, "anchors": []}, "parts": parts})


def bad_lock():
    d = os.path.join(ROOT, "parts-bad-lock")
    os.makedirs(d, exist_ok=True)
    g = "../parts-good/"
    parts = [part("nose.plain.01", "nose", catalog=1, prefix=g), part("mouth.plain.01", "mouth", catalog=2, prefix=g), part("head.plain.01", "head", catalog=2, prefix=g)]
    write("parts-bad-lock", {"schema": SCHEMA, "catalog": 2, "canvas": {"width": W, "height": H, "anchors": []}, "parts": parts})
    lock = {
        "schema": "heirloom.charparts.lock/1",
        "catalog": 2,
        "parts": {
            "nose.plain.01": {"slot": "nose", "catalog": 1},
            "mouth.plain.01": {"slot": "mouth", "catalog": 1},  # its catalog was rewritten 1 -> 2
            "ears.plain.01": {"slot": "ears", "catalog": 1},  # removed from the manifest
        },
    }
    with open(os.path.join(d, "catalog.lock.json"), "w") as f:
        json.dump(lock, f, indent=2)
        f.write("\n")
    # head.plain.01 is new but claims catalog 2, which the lock already closed


good()
bad_images()
bad_manifest()
bad_lock()
print("part fixtures written under", os.path.normpath(ROOT))
