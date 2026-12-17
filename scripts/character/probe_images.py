"""Character System V2 part validator helper: pixel facts about images, for scripts/character/parts-validate-lib.ts.

Reads a JSON list of paths on stdin, writes one JSON object {path: facts} on stdout. Read-only; needs Pillow.
Facts: w, h, mode, alpha (has an alpha channel), corners (alpha of the 4 corners TL, TR, BL, BR, 0..255),
clear (share of fully transparent pixels), haze (share of pixels with alpha 1..12: near-invisible noise left by
a bad cut-out), error (when the file cannot be read).
Run: python3 -I scripts/character/probe_images.py < paths.json
"""
import json
import sys

from PIL import Image


def probe(path):
    try:
        with Image.open(path) as im:
            im.load()
            w, h = im.size
            mode = im.mode
            has_alpha = mode in ("RGBA", "LA", "PA") or (mode == "P" and "transparency" in im.info)
            if not has_alpha:
                return {"w": w, "h": h, "mode": mode, "alpha": False}
            a = im.convert("RGBA").getchannel("A")
            hist = a.histogram()
            total = w * h
            return {
                "w": w,
                "h": h,
                "mode": mode,
                "alpha": True,
                "corners": [a.getpixel((0, 0)), a.getpixel((w - 1, 0)), a.getpixel((0, h - 1)), a.getpixel((w - 1, h - 1))],
                "clear": hist[0] / total,
                "haze": sum(hist[1:13]) / total,
            }
    except Exception as e:  # noqa: BLE001 - report any unreadable file
        return {"error": str(e)}


def main():
    paths = json.load(sys.stdin)
    json.dump({p: probe(p) for p in paths}, sys.stdout)


if __name__ == "__main__":
    main()
