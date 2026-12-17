"""Point-cloud construction for the 900 x 1061 cutout of Vishal.

Coordinates below are landmarks in that photograph. All lengths, including
the model's relative depth, stay in source pixels until the final packing.
"""
import struct

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

from portrait_detail import curve, sculpt, strands

TIERS = (12000, 28000)
HEIGHT = 785
CENTER = (453, 424)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def read_depth(args, mask, x, y):
    if args.depth:
        d = np.asarray(Image.open(args.depth).convert('F').resize(mask.shape[::-1]), dtype=float)
        return (d - d[245, 440]) * HEIGHT * args.depth_scale / max(np.ptp(d[mask]), 1e-6)

    with np.load(args.geometry) as geo:
        z = geo['body'].astype(float)
        head = geo['head'].astype(float)
    # Align the two predictions at the bridge. Feather across the collar.
    z -= z[245, 440]
    head -= head[245, 440 - 190]
    region = z[:510, 190:700]
    region += (head - region) * 0.78 * (1 - smooth(365, 455, y[:510, 190:700]))

    # Exclude background bleed around stray hairs. Extend the last reliable
    # samples to the boundary before calculating derivatives.
    valid = ndi.binary_erosion(mask, iterations=5)
    z = z[tuple(ndi.distance_transform_edt(~valid, return_distances=False, return_indices=True))]
    z = ndi.gaussian_filter(np.clip(z, -220, 30), 2.4)

    # The depth estimate flattens the area behind the lenses. Keep the
    # correction broad so the lids and lips retain their measured contours.
    def bump(cx, cy, sx, sy):
        return np.exp(-0.5 * (((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))

    z -= 8 * (bump(387, 247, 26, 19) + bump(489, 224, 26, 19))
    z += 9 * bump(443, 283, 16, 13) + 5 * bump(438, 263, 10, 26)
    z += 7 * (bump(385, 286, 26, 20) + bump(498, 265, 26, 20))
    z += 7 * bump(460, 372, 30, 18)
    return z


def glasses(n, z, rng):
    # Lens rims, bridge and temples, including their return behind the ears.
    # Each control point is x, y, z. Reduce the sampling rate where the
    # temples recede, so their points don't stack up in the front view.
    paths = [
        [(338,235,-18),(362,227,-10),(398,222,0),(418,227,4),(422,247,4),
         (416,271,3),(402,285,-3),(378,290,-9),(354,287,-15),(344,271,-17),(338,235,-18)],
        [(450,223,5),(460,211,3),(496,202,-4),(528,201,-12),(532,221,-13),
         (529,247,-13),(519,261,-10),(495,270,-4),(470,269,2),(457,254,5),(450,223,5)],
        [(420,233,5),(434,227,10),(451,228,6)],
        [(340,237,-18),(329,238,-28),(323,249,-75),(324,267,-138)],
        [(528,201,-12),(540,202,-24),(552,213,-71),(561,240,-123)]
    ]
    pieces, normals, lengths = [], [], []
    for i, path in enumerate(paths):
        if i >= 3:
            path[0] = pieces[i - 3][0]
        line = curve(path)
        if i < 3:
            skin = ndi.map_coordinates(z, line[:, 1::-1].T, order=1)
            line[:, 2] = np.maximum(line[:, 2] + 4, skin + 6)
        tangent = np.gradient(line, axis=0)
        lengths.append(np.linalg.norm(tangent * [1, 1, .28], axis=1))
        normal = np.column_stack(((line[:, 0] - 436) * .004, np.zeros(len(line)), np.ones(len(line))))
        if i >= 3:
            # Turn the normals outward with the arms instead of pointing
            # them at the camera all the way back to the ears.
            side = -1 if i == 3 else 1
            normal[:, 0] = -side * tangent[:, 2]
            normal[:, 2] = np.maximum(0, side * tangent[:, 0])
            normal /= np.maximum(1e-6, np.linalg.norm(normal, axis=1, keepdims=True))
        pieces.append(line)
        normals.append(normal)
    line = np.vstack(pieces)
    distance = np.concatenate(lengths).cumsum()
    index = distance.searchsorted((np.arange(n) + rng.uniform(.16, .84, n)) * distance[-1] / n)
    p = line[index] + rng.normal(0, 0.35, (n, 3))
    normal = np.vstack(normals)[index]
    normal[:, :2] += rng.normal(0, .12, (n, 2))
    return np.column_stack((p, np.ones(n), normal, np.ones(n)))


def sides(n, mask, z, rng):
    """Continue the visible contour around the sides with elliptical arcs.

    These points face away at rest. A side becomes visible as its normals
    turn toward the viewer. The supplied photo has no rear appearance.
    """
    row = np.arange(len(mask))
    left = ndi.gaussian_filter1d(mask.argmax(axis=1).astype(float), 4)
    right = ndi.gaussian_filter1d((mask.shape[1] - 1 - mask[:, ::-1].argmax(axis=1)).astype(float), 4)
    radius = (right - left) / 2
    # Smooth the ear / neck discontinuity toward the back of the skull.
    # The initial arc stays aligned with the observed silhouette.
    cap = np.sqrt(np.clip(1 - ((row - 205) / 166) ** 2, 0, 1))
    depth = np.where(row < 370, 75 + 66 * cap, np.clip(radius, 70, 146))
    y = np.r_[rng.uniform(45, 370, n * 2 // 3), rng.uniform(370, 1055, n - n * 2 // 3)]
    rng.shuffle(y)
    i = y.astype(int)
    sign = rng.choice([-1, 1], n)
    edge = np.where(sign < 0, left[i], right[i])
    seam = z[row, np.clip((left + 5).astype(int), 0, 899)]
    seam2 = z[row, np.clip((right - 5).astype(int), 0, 899)]
    start = np.where(sign < 0, ndi.gaussian_filter1d(seam, 14)[i], ndi.gaussian_filter1d(seam2, 14)[i])
    theta = rng.uniform(0, 1.0, n)
    blend = smooth(0, 0.57, theta) * (1 - smooth(305, 380, y))
    x = edge + sign * radius[i] * (np.cos(theta) - 1)
    x += blend * (413 + 0.11 * y + sign * 151 * cap[i] * np.cos(theta) - x)
    start += blend * (-132 - start)
    back = start - depth[i] * np.sin(theta)
    # Account for the slope along the outline at the shoulders and temples.
    slope = np.where(sign < 0, np.gradient(left)[i], np.gradient(right)[i])
    nx = sign * np.cos(theta)
    nz = -np.sin(theta) * radius[i] / depth[i]
    return np.column_stack((x, y, back, np.ones(n), nx, nx * slope, nz, np.zeros(n)))


def surface_points(mask, z, tiers, rng):
    """Relax dots on the measured surface in xyz, using no photo intensities."""
    dy, dx = np.gradient(ndi.gaussian_filter(z, 1.05))
    yi, xi = np.nonzero(mask)
    samples = np.column_stack((xi, yi, z[yi, xi]))
    # More surface fits into a pixel on a slope. Limit depth jumps at occluding
    # contours, and reserve a finer, uniform spacing for the whole head.
    area = np.minimum(2.25, np.sqrt(1 + dx[yi, xi] ** 2 + dy[yi, xi] ** 2))
    # The strand layer already covers the crown.
    crown = 1 - smooth(130, 210, yi + .19 * (xi - 447))
    resolution = 1 + .88 * (1 - smooth(355, 490, yi)) - .65 * crown
    weights = area * resolution ** 2
    p = area * resolution
    points = np.empty((0, 3))
    for count in tiers:
        start = len(points)
        seed = rng.choice(len(samples), count - start, p=p / p.sum(), replace=False)
        points = np.vstack((points, samples[seed]))
        for iteration in range(8):
            # Distances and centroids are measured on the 3D cloud so dots
            # around a ridge do not collapse onto its projected centreline.
            _, owner = cKDTree(points).query(samples, workers=-1)
            mass = np.bincount(owner, weights=weights, minlength=count)
            movable = (np.arange(count) >= start) & (mass > 0)
            centroid = np.column_stack([
                np.bincount(owner, weights=weights * axis, minlength=count)[movable] / mass[movable]
                for axis in samples.T
            ])
            step = 1.42 if iteration < 5 else 1
            q = points[movable] + step * (centroid - points[movable])
            coords = q[:, 1::-1].T
            inside = ndi.map_coordinates(mask, coords, order=0)
            q[:, 2] = ndi.map_coordinates(z, coords, order=1)
            points[np.flatnonzero(movable)[inside]] = q[inside]
        rng.shuffle(points[start:])

    coords = points[:, 1::-1].T
    return np.column_stack((points, np.ones(len(points)), -ndi.map_coordinates(dx, coords, order=1),
                            ndi.map_coordinates(dy, coords, order=1), np.ones(len(points)),
                            np.zeros(len(points))))


def horizons(cloud, z, mask, rim):
    """Sine of the highest obstructing elevation in eight compass directions."""
    surface = np.where(mask, z, -1e3)
    frames = np.full_like(z, -1e3)
    ix, iy = np.rint(rim[:, :2]).astype(int).T
    np.maximum.at(frames, (iy, ix), rim[:, 2])
    surface = np.maximum(surface, ndi.maximum_filter(frames, size=4))
    x, y, depth = cloud[:, :3].T
    result = np.zeros((len(cloud), 8))
    for i, angle in enumerate(np.arange(8) * np.pi / 4):
        for r in (4, 7, 11, 16, 23, 32, 44, 60, 82, 110):
            xy = (y - r * np.sin(angle), x + r * np.cos(angle))
            obstruction = ndi.map_coordinates(surface, xy, order=1, cval=-1e3)
            slope = (obstruction - depth - 1.6) / r
            np.maximum(result[:, i], slope, out=result[:, i])
    result /= np.sqrt(1 + result ** 2)
    # The side arcs lie behind the photographed surface in the front view.
    result[cloud[:, 6] < 0] = 0
    return result


def build(args, root, manifest):
    rng = np.random.default_rng(421)
    rgba = np.asarray(Image.open(root / 'assets/img/portrait-cutout.webp'))
    if rgba.shape != (1061, 900, 4):
        raise ValueError('Recalibrate the portrait landmarks for the new photograph.')
    x, y = np.meshgrid(np.arange(900), np.arange(1061))
    mask = rgba[:, :, 3] > 128
    # Trim the strip above the crown using its contour alone.
    crown = np.interp(np.arange(900), [330, 367, 401, 428, 450, 488, 511, 536],
                      [76, 49, 53, 42, 57, 43, 48, 68])
    mask &= y > ndi.gaussian_filter1d(crown, 4)[None, :]
    z = read_depth(args, mask, x, y)
    paths = sculpt(z)
    rim_counts = (120, 262)
    side_counts = (900, 2100)
    hair_counts = (695, 1600)
    counts = np.array(TIERS) - rim_counts - side_counts - hair_counts
    front = surface_points(mask, z, counts, rng)
    hair = strands(paths, z, mask, hair_counts[-1], rng)
    rim = glasses(rim_counts[-1], z, rng)
    side = sides(side_counts[-1], mask, z, rng)

    def interleave(layer, n):
        # The first tier includes evenly spaced samples of every strand and rim.
        chosen = (np.arange(n) * len(layer) / n).astype(int)
        return np.vstack((layer[chosen], np.delete(layer, chosen, axis=0)))

    layers = ((front, counts[0]), (interleave(hair, hair_counts[0]), hair_counts[0]),
              (interleave(rim, rim_counts[0]), rim_counts[0]), (side, side_counts[0]))
    mobile = rng.permutation(np.vstack([layer[:n] for layer, n in layers]))
    extra = rng.permutation(np.vstack([layer[n:] for layer, n in layers]))
    cloud = np.vstack((mobile, extra))
    xyz = (cloud[:, :3] - [*CENTER, -128]) * [1, -1, 1] / HEIGHT
    normal = cloud[:, 4:7]
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    horizon = horizons(cloud, z, mask, rim)
    openness = 1 - np.mean(horizon ** 2, axis=1)
    # VKP2 carries geometry, sky visibility and a directional shadow profile.
    rec = np.empty(len(cloud), dtype=[('xyz', '<i2', 3), ('sky', 'u1'), ('normal', 'i1', 2),
                                    ('flags', 'u1'), ('horizon', 'u1', 8)])
    rec['xyz'] = np.rint(xyz * 32767)
    rec['sky'] = np.rint(openness * 255)
    rec['normal'] = np.rint(normal[:, :2] * 127)
    rec['flags'] = (normal[:, 2] < 0) + 2 * cloud[:, 7]
    rec['horizon'] = np.rint(horizon * 255)
    path = root / 'assets/data/portrait.bin'
    path.write_bytes(struct.pack('<4sII', b'VKP2', len(cloud), TIERS[0]) + rec.tobytes())
    manifest['shapes']['portrait'] = dict(file=path.name, visible=len(cloud), tier1=TIERS[0])
    print(f'  wrote {path.name} ({len(cloud)} dots)')
    return xyz[:, :2], openness
