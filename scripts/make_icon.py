"""Generate Klio app icon (1024x1024 PNG) using pure Python stdlib (no Pillow required).

Design: Deep graphite #18181A surface, crisp optical geometric 'K' mark in pure white
and surgical cobalt #389BFF diagonal wedge, anti-aliased analytically (zero AI slop).
"""
import json
import math
import pathlib
import struct
import zlib

SIZE = 1024


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + tag
        + data
        + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


def _sd_box(px: float, py: float, cx: float, cy: float, hx: float, hy: float, r: float) -> float:
    dx = abs(px - cx) - (hx - r)
    dy = abs(py - cy) - (hy - r)
    out = math.hypot(max(dx, 0.0), max(dy, 0.0))
    inside = min(max(dx, dy), 0.0)
    return out + inside - r


def _sd_capsule(px: float, py: float, ax: float, ay: float, bx: float, by: float, r: float) -> float:
    pax = px - ax
    pay = py - ay
    bax = bx - ax
    bay = by - ay
    denom = bax * bax + bay * bay
    h = max(0.0, min(1.0, (pax * bax + pay * bay) / denom)) if denom > 0 else 0.0
    return math.hypot(pax - bax * h, pay - bay * h) - r


def _mix(a: int, b: int, t: float) -> int:
    return int(round(a + (b - a) * t))


def render_icon(out_paths: list[pathlib.Path]) -> None:
    # Colors: Graphite #18181A background, subtle inner frame #26272B,
    # pure white pillar + upper arm, surgical cobalt #389BFF lower arm.
    bg = (0x18, 0x18, 0x1A)
    frame_tint = (0x26, 0x27, 0x2B)
    white = (0xFF, 0xFF, 0xFF)
    cobalt = (0x38, 0x9B, 0xFF)

    rows = bytearray(SIZE * (1 + SIZE * 3))
    stride = 1 + SIZE * 3

    for y in range(SIZE):
        row_off = y * stride
        rows[row_off] = 0
        ny = (y + 0.5) / SIZE

        for x in range(SIZE):
            nx = (x + 0.5) / SIZE

            # Subtle centered geometric container ring
            d_ring = abs(_sd_box(nx, ny, 0.5, 0.5, 0.36, 0.36, 0.10)) - 0.004
            ring_alpha = max(0.0, min(1.0, (0.0025 - d_ring) / 0.004))

            # Left vertical stem of 'K'
            d_stem = _sd_capsule(nx, ny, 0.355, 0.28, 0.355, 0.72, 0.056)
            # Upper-right arm in white
            d_upper = _sd_capsule(nx, ny, 0.435, 0.50, 0.665, 0.28, 0.052)
            white_d = min(d_stem, d_upper)
            white_alpha = max(0.0, min(1.0, (0.0018 - white_d) / 0.0036))

            # Lower-right wing in surgical cobalt
            d_lower = _sd_capsule(nx, ny, 0.455, 0.515, 0.675, 0.72, 0.052)
            cobalt_alpha = max(0.0, min(1.0, (0.0018 - d_lower) / 0.0036))

            r, g, b = bg
            if ring_alpha > 0.0:
                r = _mix(r, frame_tint[0], ring_alpha * 0.85)
                g = _mix(g, frame_tint[1], ring_alpha * 0.85)
                b = _mix(b, frame_tint[2], ring_alpha * 0.85)

            if cobalt_alpha > 0.0:
                r = _mix(r, cobalt[0], cobalt_alpha)
                g = _mix(g, cobalt[1], cobalt_alpha)
                b = _mix(b, cobalt[2], cobalt_alpha)

            if white_alpha > 0.0:
                r = _mix(r, white[0], white_alpha)
                g = _mix(g, white[1], white_alpha)
                b = _mix(b, white[2], white_alpha)

            px_off = row_off + 1 + x * 3
            rows[px_off] = r
            rows[px_off + 1] = g
            rows[px_off + 2] = b

    ihdr = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(rows), level=6)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", idat)
        + _png_chunk(b"IEND", b"")
    )

    for p in out_paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(png)


def write_asset_catalog(root: pathlib.Path) -> None:
    assets_root = root / "Klio" / "Assets.xcassets"
    assets_root.mkdir(parents=True, exist_ok=True)
    (assets_root / "Contents.json").write_text(
        json.dumps({"info": {"author": "xcode", "version": 1}}, indent=2) + "\n",
        encoding="utf-8",
    )
    appicon = assets_root / "AppIcon.appiconset"
    appicon.mkdir(parents=True, exist_ok=True)
    contents = {
        "images": [
            {
                "filename": "icon-1024.png",
                "idiom": "universal",
                "platform": "ios",
                "size": "1024x1024",
            }
        ],
        "info": {"author": "xcode", "version": 1},
    }
    (appicon / "Contents.json").write_text(
        json.dumps(contents, indent=2) + "\n",
        encoding="utf-8",
    )


def main() -> None:
    root = pathlib.Path(__file__).resolve().parent.parent
    write_asset_catalog(root)
    render_icon(
        [
            root / "icon.png",
            root / "Klio" / "Assets.xcassets" / "AppIcon.appiconset" / "icon-1024.png",
        ]
    )


if __name__ == "__main__":
    main()
