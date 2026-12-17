#!/usr/bin/env python3
"""
Build the dot shapes the site's particle field morphs between.

Weighted Voronoi stippling places points at the centres of their nearest
regions of density. The portrait also has depth, separate glasses and
side surfaces. Its geometry can be prepared with estimate_portrait.py.

Usage
  python tools/build_shapes.py                       # rebuild every shape
  python tools/build_shapes.py --only portrait       # rebuild one shape
  python tools/build_shapes.py --depth depth.png     # real depth for the portrait, e.g. rendered
                                                     # from a 3D face scan (white = nearer)
  python tools/build_shapes.py --preview out/        # also write PNG previews of each shape

Needs numpy, scipy and pillow.
"""
import argparse
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.spatial import cKDTree

import portrait

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "src"
OUT = ROOT / "assets" / "data"

COUNT = 28000          # VKS2 capacity
TIER1 = 12000          # VKS2 base tier
PX_PER_DOT = 40        # raster pixels per dot while relaxing; higher = smoother, slower
ITERATIONS = 40        # relaxation passes per tier

# How many dots each shape shows. Small shapes show fewer so every section reads at the same
# density; their leading dots are relaxed as a complete pattern of their own.
VISIBLE = {"india": 12000, "ship": 2400, "fourth": 2600}

# elevation grid in tools/src/india_elevation.png: metres, equirectangular, north-west corner first
DEM_LON0, DEM_LAT1, DEM_STEP = 67.5, 37.5, 0.04


def tiers_for(name):
    """Tier boundaries: what the site shows, what phones get, and the full set."""
    return tuple(sorted({VISIBLE[name], TIER1, COUNT}))

rng = np.random.default_rng(1604)


# ---------------------------------------------------------------- stippling

def stipple(density, tiers=(TIER1, COUNT), iterations=ITERATIONS):
    """Weighted Lloyd relaxation on a density raster, tier by tier.

    tiers are cumulative counts, e.g. (3200, 12000, 28000): the first 3200 dots relax on their
    own, the next ones relax into the gaps around them (with the earlier dots held still), and so
    on, so every tier boundary is itself an evenly spaced pattern. Returns (count, 2) pixels."""
    ys, xs = np.nonzero(density > 1e-6)
    w = density[ys, xs].astype(np.float64)
    pix = np.column_stack([xs + 0.5, ys + 0.5])
    prob = w / w.sum()

    def seed(n):
        idx = rng.choice(len(w), size=n, p=prob)
        return pix[idx] + rng.random((n, 2)) - 0.5

    pts = np.empty((0, 2))
    fixed = 0
    sizes = np.diff([0, *tiers])
    for n in sizes:
        pts = np.vstack([pts, seed(int(n))])
        for it in range(iterations):
            _, owner = cKDTree(pts).query(pix, workers=-1)
            mass = np.bincount(owner, weights=w, minlength=len(pts))
            cx = np.bincount(owner, weights=w * pix[:, 0], minlength=len(pts))
            cy = np.bincount(owner, weights=w * pix[:, 1], minlength=len(pts))
            movable = np.arange(len(pts)) >= fixed
            alive = movable & (mass > 0)
            # over-relax early passes to converge faster, settle with plain Lloyd steps
            omega = 1.7 if it < iterations * 0.6 else 1.0
            target = np.column_stack([cx[alive] / mass[alive], cy[alive] / mass[alive]])
            pts[alive] += omega * (target - pts[alive])
            dead = movable & (mass <= 0)
            if dead.any():
                pts[dead] = seed(int(dead.sum()))
        fixed = len(pts)
        print(f"    tier of {n} dots relaxed")
    # shuffle inside each tier so dot order carries no spatial pattern between shapes
    order = np.concatenate([start + rng.permutation(int(n)) for start, n in zip([0, *tiers[:-1]], sizes)])
    return pts[order]


def upscale_for(density, count=COUNT):
    """Scale factor so the active area holds about PX_PER_DOT raster pixels per dot."""
    active = float((density > 1e-6).sum())
    return max(1.0, np.sqrt(PX_PER_DOT * count / active))


def resize(arr, scale):
    h, w = arr.shape
    im = Image.fromarray(arr.astype(np.float32), mode="F")
    return np.asarray(im.resize((round(w * scale), round(h * scale)), Image.BILINEAR), dtype=np.float64)


def edge_map(mask, sigma):
    e = ndimage.gaussian_gradient_magnitude(mask.astype(np.float64), sigma)
    return e / (e.max() or 1)


def sample(arr, pts):
    h, w = arr.shape
    x = np.clip(pts[:, 0].astype(int), 0, w - 1)
    y = np.clip(pts[:, 1].astype(int), 0, h - 1)
    return arr[y, x]


# ---------------------------------------------------------------- file output

def normals_from_height(hfield, unit_per_px, pts):
    """Surface normals (N, 3) of a height field (in shape units) at pixel positions pts."""
    gy, gx = np.gradient(hfield)
    dx = sample(gx, pts) / unit_per_px           # dH/dx in shape units
    dy = -sample(gy, pts) / unit_per_px          # image rows grow downwards, shape y grows upwards
    n = np.column_stack([-dx, -dy, np.ones(len(pts))])
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def write_shape(name, unit, z, luma, normal, meta, manifest):
    """unit: (N, 2) positions in shape units, z: (N,), luma: (N,) in 0..1, normal: (N, 3) facing the viewer."""
    minx, miny = unit.min(axis=0)
    maxx, maxy = unit.max(axis=0)
    zmax = float(np.abs(z).max() or 1e-6)
    qx = np.round((unit[:, 0] - minx) / (maxx - minx) * 65535).astype(np.uint16)
    qy = np.round((unit[:, 1] - miny) / (maxy - miny) * 65535).astype(np.uint16)
    qz = np.clip(np.round(z / zmax * 127), -127, 127).astype(np.int8)
    ql = np.clip(np.round(luma * 255), 0, 255).astype(np.uint8)
    qn = np.clip(np.round(normal[:, :2] * 127), -127, 127).astype(np.int8)
    rec = np.zeros(len(unit), dtype=[("x", "<u2"), ("y", "<u2"), ("z", "i1"), ("l", "u1"), ("nx", "i1"), ("ny", "i1")])
    rec["x"], rec["y"], rec["z"], rec["l"], rec["nx"], rec["ny"] = qx, qy, qz, ql, qn[:, 0], qn[:, 1]
    header = b"VKS2" + struct.pack("<II5f", len(unit), TIER1, minx, maxx, miny, maxy, zmax)
    (OUT / f"{name}.bin").write_bytes(header + rec.tobytes())
    manifest["shapes"][name] = {
        "file": f"{name}.bin",
        "visible": VISIBLE[name],
        "aspect": round(float((maxx - minx) / (maxy - miny)), 4),
        "width": round(float(maxx - minx), 4),
        "height": round(float(maxy - miny), 4),
        **meta,
    }
    kb = (len(header) + rec.nbytes) / 1024
    print(f"  wrote {name}.bin ({len(unit)} dots, {kb:.0f} KB)")


def preview(name, unit, luma, folder, height=1400):
    folder.mkdir(parents=True, exist_ok=True)
    minx, miny = unit.min(axis=0)
    maxx, maxy = unit.max(axis=0)
    s = height / (maxy - miny)
    w = int((maxx - minx) * s) + 40
    im = Image.new("L", (w, height + 40), 20)
    d = ImageDraw.Draw(im)
    for (x, y), l in zip(unit, luma):
        px, py = (x - minx) * s + 20, (maxy - y) * s + 20
        v = int(90 + 165 * l)
        d.ellipse([px - 1.3, py - 1.3, px + 1.3, py + 1.3], fill=v)
    im.save(folder / f"{name}.png")


# ---------------------------------------------------------------- shapes

def build_india(args):
    geo = json.loads((SRC / "india.json").read_text())
    base_h = 700
    aspect = geo["aspect"]
    Hh = base_h
    Ww = int(Hh * aspect) + 16

    def raster(Hh, Ww):
        im = Image.new("L", (Ww, Hh), 0)
        d = ImageDraw.Draw(im)
        for ring in geo["rings"]:
            pts = [(Ww / 2 + ring[i] * Hh * 0.48, Hh / 2 - ring[i + 1] * Hh * 0.48) for i in range(0, len(ring), 2)]
            d.polygon(pts, fill=255)
        return np.asarray(im, dtype=np.float64) / 255

    probe = raster(Hh, Ww)
    scale = upscale_for(probe)
    Hh, Ww = round(base_h * scale), round((int(base_h * aspect) + 16) * scale)
    mask = raster(Hh, Ww)
    edge = edge_map(mask, 1.1 * scale)

    # dots gather towards Bhopal and thin out towards the borders, with a ring marking the city
    bx, by = geo["bhopal"]
    cx, cy = Ww / 2 + bx * Hh * 0.48, Hh / 2 - by * Hh * 0.48
    yy, xx = np.mgrid[0:Hh, 0:Ww]
    rr = np.hypot(xx - cx, yy - cy) / (Hh * 0.96)
    home = np.exp(-((rr / 0.32) ** 2))
    ring = np.exp(-(((rr - 0.022) / 0.0035) ** 2)) + np.exp(-((rr / 0.004) ** 2))
    density = mask * (0.32 + 0.68 * home) + edge * 1.5 + ring * 2.4
    print(f"  india raster {Ww}x{Hh}")
    pts = stipple(density, tiers_for("india"))
    luma = np.clip(0.38 + 0.3 * sample(home, pts) + 0.5 * sample(edge, pts) + sample(ring, pts), 0, 1)
    k = Hh * 0.96
    unit = np.column_stack([(pts[:, 0] - Ww / 2) / k, -(pts[:, 1] - Hh / 2) / k])

    # terrain: elevation (SRTM-based terrain tiles, see tools/src) under every pixel of the map
    proj = geo["proj"]
    dem = np.asarray(Image.open(SRC / "india_elevation.png"), dtype=np.float64)
    xd = (xx - Ww / 2) / (Hh * 0.48)
    yd = (Hh / 2 - yy) / (Hh * 0.48)
    lon = (xd / proj["scale"] + proj["cx"]) / np.cos(np.radians(proj["lat0"]))
    lat = yd / proj["scale"] + proj["cy"]
    rows = (DEM_LAT1 - lat) / DEM_STEP
    cols = (lon - DEM_LON0) / DEM_STEP
    elev = ndimage.map_coordinates(dem, [rows, cols], order=1, mode="nearest") * (mask > 0.5)
    # log curve: lifts hills and plateaus without amplifying small noise on the plains
    rise = np.log1p(np.clip(ndimage.gaussian_filter(elev, 3 * scale), 0, 8000) / 250) / np.log1p(8000 / 250)
    # depth stays low (the Himalaya rise about 3% of the map's height); the lighting reads a
    # much steeper relief so hills and valleys still catch the light
    z = sample(rise, pts) * 0.03 + rng.normal(0, 0.0015, len(unit))
    normal = normals_from_height(rise * 0.4, 1 / k, pts)
    return unit, z, luma, normal, {"bhopal": [round(bx * 0.5, 5), round(by * 0.5, 5)]}


SHIP_PARTS = [
    "M55 168 L930 156 L974 144 L950 180 L918 214 L92 214 L60 198 Z",   # hull
    "M226 158 L226 124 L392 124 L404 158 Z",                            # aft hangar
    "M332 124 L337 84 L345 84 L350 124 Z",                              # aft mast
    "M438 158 L450 102 L510 102 L518 158 Z",                            # funnel
    "M446 96 L514 96 L514 104 L446 104 Z",
    "M552 158 L552 118 L594 110 L690 110 L704 158 Z",                   # bridge
    "M588 110 L598 92 L676 92 L690 110 Z",
    "M618 92 L627 34 L637 34 L648 92 Z",                                # main mast
    "M600 50 L664 50 L664 54 L600 54 Z",
    "M716 156 L716 148 L772 148 L772 156 Z",                            # missile cells
    "M800 155 L807 139 L848 139 L854 155 Z",                            # gun turret
    "M846 141 L904 136 L905 140 L847 145 Z",                            # barrel
]
SHIP_ELLIPSES = [(341, 78, 11, 9), (632, 28, 14, 5)]   # radome, radar
SHIP_RECTS = [(298, 96, 2, 28), (488, 72, 2, 30), (668, 70, 2, 40)]  # antennas


def build_ship(args):
    def raster(k):
        W, H = round(1000 * k), round(310 * k)
        im = Image.new("L", (W, H), 0)
        d = ImageDraw.Draw(im)
        for path in SHIP_PARTS:
            nums = [float(t) for t in path.replace("M", " ").replace("L", " ").replace("Z", " ").split()]
            d.polygon([(nums[i] * k, nums[i + 1] * k) for i in range(0, len(nums), 2)], fill=255)
        for x, y, rx, ry in SHIP_ELLIPSES:
            d.ellipse([(x - rx) * k, (y - ry) * k, (x + rx) * k, (y + ry) * k], fill=255)
        for x, y, w, h in SHIP_RECTS:
            d.rectangle([x * k, y * k, (x + w) * k, (y + h) * k], fill=255)
        return np.asarray(im, dtype=np.float64) / 255

    k = upscale_for(raster(1.0))
    mask = raster(k)
    H, W = mask.shape
    edge = edge_map(mask, 0.9 * k)
    density = mask * 0.5 + edge * 1.3
    # the sea: dotted swell lines under the hull, spaced wider as they come towards the viewer
    yy, xx = np.mgrid[0:H, 0:W] / k
    for j in range(8):
        y0 = 217 + 4.2 * j ** 1.45
        band = np.exp(-(((yy - y0) / (0.7 + j * 0.12)) ** 2))
        dash = 0.55 + 0.45 * np.sin(xx * (0.045 - j * 0.003) + j * 1.7)
        fade = np.clip(1 - np.abs(xx - 520) / (430 + j * 40), 0, 1) ** 0.6
        density += band * dash * fade * (0.42 - j * 0.035)
    print(f"  ship raster {W}x{H}")
    pts = stipple(density, tiers_for("ship"))
    sea = pts[:, 1] / k > 214.5
    luma = np.where(sea, 0.28, np.clip(0.45 + 0.55 * sample(edge, pts), 0, 1))
    z = np.where(sea, rng.normal(0, 0.03, len(pts)), rng.normal(0, 0.008, len(pts)))
    unit = np.column_stack([(pts[:, 0] / k - 500) / 1000, -(pts[:, 1] / k - 150) / 1000])
    # a rounded bevel along every edge so the hull and superstructure catch light like solid steel
    bevel = np.sqrt(np.clip(ndimage.distance_transform_edt(mask > 0.5) / (7 * k), 0, 1)) * 0.005
    normal = normals_from_height(ndimage.gaussian_filter(bevel, k), 1 / (1000 * k), pts)
    normal[sea] = [0, 0.55, 0.835]  # the sea faces up and towards the viewer
    return unit, z, luma, normal, {}


def build_fourth(args):
    font_path = SRC / "InstrumentSerif-Italic.ttf"

    def raster(size):
        font = ImageFont.truetype(str(font_path), size)
        l, t, r, b = font.getbbox("4th")
        pad = int(size * 0.08)
        im = Image.new("L", (r - l + pad * 2, b - t + pad * 2), 0)
        ImageDraw.Draw(im).text((pad - l, pad - t), "4th", font=font, fill=255)
        return np.asarray(im, dtype=np.float64) / 255

    base = 400
    scale = upscale_for(raster(base))
    mask = raster(round(base * scale))
    edge = edge_map(mask, 0.9 * scale)
    density = mask * 0.62 + edge * 1.3
    print(f"  fourth raster {mask.shape[1]}x{mask.shape[0]}")
    pts = stipple(density, tiers_for("fourth"))
    ys, xs = np.nonzero(mask > 0.5)
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    h = ys.max() - ys.min()
    unit = np.column_stack([(pts[:, 0] - cx) / h, -(pts[:, 1] - cy) / h])
    luma = np.clip(0.45 + 0.55 * sample(edge, pts), 0, 1)
    z = rng.normal(0, 0.012, len(unit))
    bevel = np.sqrt(np.clip(ndimage.distance_transform_edt(mask > 0.5) * (1 / h) / 0.025, 0, 1)) * 0.012
    normal = normals_from_height(ndimage.gaussian_filter(bevel, scale), 1 / h, pts)
    return unit, z, luma, normal, {}


BUILDERS = {"portrait": portrait.build, "india": build_india, "ship": build_ship, "fourth": build_fourth}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", choices=BUILDERS, action="append")
    ap.add_argument("--geometry", type=Path, default=ROOT / ".preview" / "geometry.npz", help="output of estimate_portrait.py")
    ap.add_argument("--depth", help="depth image aligned with portrait-cutout.webp, white = nearer")
    ap.add_argument("--depth-scale", type=float, default=0.3, help="depth range in portrait heights")
    ap.add_argument("--preview", type=Path, help="folder for PNG previews")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    mpath = OUT / "shapes.json"
    manifest = json.loads(mpath.read_text()) if mpath.exists() else {}
    manifest.update({"count": COUNT, "tier1": TIER1})
    manifest.setdefault("shapes", {})

    for name in args.only or BUILDERS:
        print(f"{name}:")
        if name == "portrait":
            if args.depth or args.geometry.is_file():
                unit, luma = portrait.build(args, ROOT, manifest)
                if args.preview:
                    preview(name, unit, luma, args.preview)
                    m = portrait.TIERS[0]
                    preview(f"{name}-phone", unit[:m], luma[:m], args.preview)
            elif args.only or not (OUT / "portrait.bin").exists():
                ap.error("Run estimate_portrait.py first or supply --depth")
            else:
                print("  using the prebuilt portrait (no offline depth estimate)")
            continue
        unit, z, luma, normal, meta = BUILDERS[name](args)
        write_shape(name, unit, z, luma, normal, meta, manifest)
        if args.preview:
            preview(name, unit, luma, args.preview)
            preview(f"{name}-phone", unit[:TIER1], luma[:TIER1], args.preview)

    mpath.write_text(json.dumps(manifest, indent=2) + "\n")
    print("wrote shapes.json")


if __name__ == "__main__":
    main()
