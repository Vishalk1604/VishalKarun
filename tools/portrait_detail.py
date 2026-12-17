"""Surface details below the resolution of the single-view depth estimate.

Control points follow the cutout in source pixels. They locate features, not
their brightness. Depth is positive toward the camera, image y points down.
"""
import numpy as np
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline


def curve(points):
    distance = np.r_[0, np.linalg.norm(np.diff(points, axis=0), axis=1).cumsum()]
    return CubicSpline(distance, points)(np.linspace(0, distance[-1], int(distance[-1] * 3)))


def ridge(surface, points, width, height, *, envelope=None):
    """Displace a narrow band along a curved centreline, tapering the ends."""
    path = curve(points)
    start = np.maximum(0, np.floor(path.min(axis=0) - width * 4).astype(int))
    end = np.ceil(path.max(axis=0) + width * 4).astype(int)
    x, y = start
    patch = surface[y:end[1], x:end[0]]
    # Distance to the nearest sample along the curve, with parameter for taper.
    pixels = np.rint(path - start).astype(int)
    indices = np.zeros(patch.shape, dtype=int)
    indices[pixels[:, 1], pixels[:, 0]] = np.arange(1, len(path) + 1)
    closest = ndi.distance_transform_edt(indices == 0, return_distances=False, return_indices=True)
    i = indices[tuple(closest)] - 1
    py, px = np.indices(i.shape)
    r2 = (px + x - path[i, 0]) ** 2 + (py + y - path[i, 1]) ** 2
    t = i / (len(path) - 1)
    profile = np.exp(-r2 / (2 * width ** 2)) * (0.16 + 0.84 * np.sin(t * np.pi) ** 0.48)
    if envelope is None:
        patch += height * profile
    else:
        # Overlapping locks share a scalp. Adding all their heights would
        # cause a spike at the parting and at every crossing.
        band = envelope[y:end[1], x:end[0]]
        np.maximum(band, height * profile, out=band)
    return path


# Guides for the crown, left temple, fringe and right temple. The two sides
# differ substantially in both curl direction and length in the photograph.
LOCKS = [
    [(435,74),(409,55),(372,53),(344,63),(335,81)],
    [(435,85),(398,69),(374,74),(350,100),(326,115)],
    [(409,78),(370,67),(348,74),(323,97),(300,110)],
    [(390,85),(359,104),(336,106),(311,121),(291,150)],
    [(369,105),(343,121),(312,141),(304,167),(280,188)],
    [(339,95),(316,99),(297,118),(288,144),(283,170)],
    [(329,131),(305,156),(296,188),(276,213),(274,230)],
    [(340,132),(313,172),(310,200),(294,222),(297,255)],
    [(333,164),(315,194),(319,225),(306,260),(320,285)],
    [(348,175),(329,202),(332,222),(321,255),(331,284)],
    [(409,80),(402,101),(381,126),(348,152),(332,179),(323,210)],
    [(390,97),(379,120),(356,128),(333,154),(327,174)],
    [(404,98),(386,133),(364,157),(350,183),(346,213),(331,233)],
    [(409,116),(381,144),(367,172),(361,199),(347,222)],
    [(403,130),(388,160),(383,188),(398,207),(414,207),(421,198)],
    [(415,100),(428,125),(419,148),(399,166),(398,191),(407,201)],
    [(413,85),(428,108),(433,139),(420,156),(411,171)],
    [(422,96),(442,124),(442,151),(440,170),(448,186)],
    [(427,80),(445,98),(452,128),(476,143),(479,156),(464,159)],
    [(438,87),(470,112),(470,130),(486,147),(496,176),(489,189)],
    [(438,79),(462,92),(486,120),(484,142),(501,160),(507,186)],
    [(418,70),(429,54),(427,44),(416,38)],
    [(432,73),(449,60),(477,63),(503,54),(529,64)],
    [(435,79),(457,71),(487,80),(519,74),(547,91)],
    [(442,78),(468,86),(505,95),(539,92),(566,109)],
    [(457,88),(484,112),(517,116),(549,111),(575,130)],
    [(489,103),(508,128),(540,133),(572,146),(586,169)],
    [(501,117),(520,147),(559,158),(577,175),(587,194)],
    [(495,131),(511,161),(546,176),(573,196),(579,214)],
    [(514,154),(531,181),(556,193),(564,216),(577,226)],
    [(511,162),(525,193),(548,207),(559,232),(563,246)],
    [(524,76),(552,96),(562,123),(580,145),(588,171)],
    [(515,101),(536,124),(557,137),(574,156),(576,178)],
]


def sculpt(z):
    # Brows, eyelids and the crease below the lids behind the two lenses.
    for x, y in [(385, 248), (489, 226)]:
        def arc(points, width, height):
            ridge(z, [(x + u, y + v - 0.21 * u) for u, v in points], width, height)
        arc([(-34,-13),(-14,-23),(9,-22),(32,-16)], 5, 6.5)
        arc([(-23,2),(-11,-4),(5,-5),(23,1)], 2.8, 4.6)
        arc([(-23,3),(-8,0),(6,0),(23,2)], 1.75, -3.4)
        arc([(-22,4),(0,8),(21,3)], 3, 3.2)

    # Nose wings, nostrils, cheek creases, lip line and chin.
    for width, height, path in [
        (5, 5, [(411,293),(421,287),(434,291)]),
        (5, 5, [(449,285),(462,279),(475,282)]),
        (2.6,-5, [(410,297),(421,294),(429,297)]),
        (2.6,-5, [(455,291),(465,286),(475,285)]),
        (4,-4, [(401,301),(397,316),(408,335)]),
        (4,-4, [(478,286),(496,293),(506,314)]),
        (4.5,5, [(403,330),(433,320),(448,320),(458,316),(476,316),(504,312)]),
        (2.2,-6.5, [(398,326),(411,332),(448,327),(485,321),(503,312)]),
        (5.2,6, [(410,335),(434,339),(456,337),(480,328),(500,315)]),
        (4,-4, [(425,348),(455,350),(483,338)]),
        (9,5, [(370,354),(409,387),(466,394),(509,377),(544,335)]),
        (5,7, [(330,279),(337,305),(350,326),(359,337)]),
        (5,7, [(563,240),(567,261),(564,285),(553,299)]),
        # The raised collar, zip, sleeve seams and fabric folds.
        (5,10, [(362,363),(389,407),(446,432),(480,439),(545,418),(578,359)]),
        (4,6, [(348,434),(378,485),(449,515),(476,518),(552,491),(594,439)]),
        (3,6, [(471,436),(472,485),(472,579),(471,705)]),
        (7,7, [(459,455),(464,475),(476,481),(483,460)]),
        (8,-12, [(175,550),(192,697),(232,791),(265,916),(282,1058)]),
        (8,-14, [(759,550),(732,694),(705,775),(721,875),(710,1002)]),
        (11,10, [(569,463),(644,471),(693,495),(739,535)]),
        (8,-9, [(568,473),(629,491),(689,510),(736,536)]),
        (13,10, [(82,921),(120,919),(163,937),(193,945)]),
        (14,11, [(737,952),(785,920),(829,906),(868,881)]),
    ]:
        ridge(z, path, width, height)

    locks = np.zeros_like(z)
    paths = []
    for i, controls in enumerate(LOCKS):
        width = 5.8 + 2.1 * np.sin(i * 3.6)
        path = ridge(z, controls, width, 11 + 3 * np.cos(i * 1.7), envelope=locks)
        paths.append(path)
    z += ndi.gaussian_filter(locks, 1.25)
    return paths


def strands(paths, z, mask, count, rng):
    """Track the crests of the locks with paired, lifted strands in 3D."""
    lines = []
    for i, path in enumerate(paths):
        t = np.linspace(0, 1, len(path))
        tangent = np.gradient(path, axis=0)
        tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
        across = tangent[:, ::-1] * [-1, 1]
        for side in (-1, 1):
            wave = np.sin(t * 7.8 + i + side)
            offset = (side * 2.5 + wave * 1.4) * (0.5 + 0.5 * np.sin(t * np.pi))
            xy = path + across * offset[:, None]
            coords = xy[:, ::-1].T
            depth = ndi.map_coordinates(z, coords, order=1) + (3.5 + 2.8 * wave) * np.sin(t * np.pi)
            valid = ndi.map_coordinates(mask, coords, order=0)
            # Keep a few free ends, without bridging over the silhouette.
            for part in ndi.find_objects(ndi.label(valid)[0]):
                if part[0].stop - part[0].start > 12:
                    lines.append(np.column_stack((xy[part], depth[part], across[part] * side)))

    # Sample by 3D arc length. Interleave the two render tiers along the
    # strands so the mobile budget still describes each lock.
    line = np.vstack(lines)
    lengths = np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1)
    lengths[np.cumsum([len(l) for l in lines[:-1]]) - 1] = 0
    distance = np.r_[0, lengths.cumsum()]
    steps = (np.arange(count) + rng.uniform(.12, .88, count)) * distance[-1] / count
    samples = line[distance.searchsorted(steps)]
    p = samples[:, :3] + rng.normal(0, .31, (count, 3))
    coords = p[:, 1::-1].T
    dy, dx = np.gradient(z)
    nxy = np.column_stack((-ndi.map_coordinates(dx, coords, order=1),
                          ndi.map_coordinates(dy, coords, order=1)))
    nxy += samples[:, 3:] * [.48, -.48]
    return np.column_stack((p, np.ones(count), nxy, np.ones(count), np.zeros(count)))
