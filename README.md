# Vishal Karun: portfolio

Personal portfolio of **Vishal Karun**, full-stack developer and B.Tech CSE (AI & ML) student at VIT Bhopal.

The whole page is one field of dots that reshapes itself as you scroll: my portrait, a globe, a map of India
gathered around Bhopal, the destroyer silhouette for my Mazagon Dock internship, a double helix, a coil behind the
project reel, a "4th" for the Canara Bank hackathon, and finally a frame around the contact email.

## How the dots work

- **Stippling, not random sampling.** The image-based shapes are precomputed by `tools/build_shapes.py` with
  weighted Voronoi stippling: every dot is repeatedly moved to the weighted centre of the area nearest to it, so
  dots never clump or leave holes and tone comes from spacing alone.
- **Tiers.** Each shape file is ordered so that its leading dots form a complete pattern by themselves. Phones
  load the first 12,000 dots of every shape, larger screens all 28,000, and small shapes (the ship, the "4th",
  the email frame) only show as many dots as their area needs, so every section reads at the same density.
- **Lit in 3D.** Every dot carries a surface normal, and the cursor is a point light: dots brighten by how
  squarely they face it, with a glint where they mirror it, so the globe lights on its near side, India's
  mountains on their slopes, and each strand of the helix along its side.
- **Crisp rendering.** `js/particles.js` is a hand-written WebGL renderer. Every dot is an analytically
  antialiased disc of the same size (a fixed share of the viewport height), so the field stays sharp on any screen.
- Geometric shapes (globe, helix, coil, frame) are generated in `js/shapes.js` from Fibonacci and golden-ratio
  sequences, which are evenly spaced for any number of dots.

## Stack

- Plain HTML, CSS and JavaScript (ES modules). No framework and no build step for the site itself.
- [Lenis](https://github.com/darkroomengineering/lenis) for smooth scrolling (vendored in `vendor/`, MIT).
- Geist, Geist Mono and Instrument Serif.

## Structure

```
index.html              markup for every section
css/style.css           design tokens (colour, type scale, spacing), components, layout
js/data.js              projects and links: edit this to update the site
js/main.js              preloader, scroll timeline, project reel and covers, details panel
js/particles.js         WebGL dot renderer
js/shapes.js            shape loader and geometric shapes
js/cursor.js            dot cursor with its fading trail
assets/data/            precomputed dot shapes (*.bin) and their manifest (shapes.json)
assets/img/             portrait cut-out, project screenshots, social image, favicon
tools/build_shapes.py   builds assets/data from the sources in tools/src
vendor/                 Lenis
```

## Run locally

```bash
python tools/serve.py
```

Then open http://localhost:5173. This server turns browser caching off, so every reload shows your latest edits
(any static server works too, but may show stale files until a hard refresh).

## Update content

- Projects, links and project panel copy: `js/data.js`.
- Experience, toolkit, awards and certifications: the matching section in `index.html`.
- Résumé: replace `assets/Vishal_Karun_Resume.pdf`.

## Rebuild the dot shapes

Needs Python 3 with `numpy`, `scipy` and `pillow`:

```bash
python tools/build_shapes.py                    # everything, about a minute
python tools/build_shapes.py --only portrait    # just one shape
```

The portrait comes from `assets/img/portrait-cutout.webp` (a background-free photo). Its depth is estimated from
the silhouette. With a real 3D scan of the face (for example from an iPhone's Face ID camera or LiDAR), render a
front-facing depth image aligned with the cut-out (white = nearer) and pass it in:

```bash
python tools/build_shapes.py --only portrait --depth face-depth.png --depth-scale 0.3
```

### Shape file format

`VKS2` header (little endian): magic, `u32` dot count, `u32` phone tier, `f32` min x, max x, min y, max y, max |z|.
Then one 8-byte record per dot: `u16` x, `u16` y (both scaled into the bounds), `i8` z, `u8` brightness,
`i8` normal x, `i8` normal y (the normal's z faces the viewer). Normals let the cursor light every dot in 3D.

India's depth comes from real elevation (`tools/src/india_elevation.png`, metres on a 0.04° grid), kept shallow on
purpose: the Himalaya rise about 3% of the map's height.

## Credits

- India outline: [DataMeet maps](https://github.com/datameet/maps) (India composite boundary).
- India elevation: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Terrarium; built from SRTM,
  ETOPO1 and other public sources).
- Instrument Serif by the Instrument Serif Project Authors, SIL Open Font License (`tools/src/OFL.txt`).
- Layout and motion inspired by [Daniel Ingrassia's portfolio](https://ingrassiadaniel.it/).
- Lenis © darkroom.engineering, MIT licence (see `vendor/LICENSE-lenis.txt`).
