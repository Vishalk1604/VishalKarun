# Vishal Karun’s portfolio

Personal site of **Vishal Karun**, full-stack developer and B.Tech CSE (AI & ML) student at VIT Bhopal.

The opening portrait assembles from dots. It turns slightly toward the mouse, up to about 5° horizontally and 3° vertically. The glowing cursor acts as a white point light and opens into a glass circle over interactive elements. Reduced motion skips the animated entrance, mouse tilt, idle movement, cursor trail, email ripple and smooth scrolling.

Scroll to follow the dot field through the globe, India, the shipyard, a helix, the project reel, the hackathon result and the contact section. The project reel also has previous and next buttons. With a card focused, use the left and right arrow keys to change cards, Enter to open details and Escape to close.

## Run locally

Serve the repository as a static site with ES modules. The development server disables caching.

```bash
python tools/serve.py
```

Open [the local portfolio](http://localhost:5173). To make a single file that can be opened directly without a server, run `node tools/preview.mjs` and open `.preview/Portfolio.html`. Regenerate that file after edits.

## Update the site

- Edit projects, metrics, screenshots and links in `js/data.js`.
- Edit the introduction, experience, toolkit, awards, contact links and metadata in `index.html`.
- Replace `assets/Vishal_Karun_Resume.pdf` to update the résumé.
- Edit typography, spacing, animation and responsive layouts in `css/style.css`.

## How the portrait works

The input is the existing 900 × 1061 cutout of Vishal. During offline preprocessing, MoGe-2 estimates relative depth for the upper body and a tighter crop of the head. Both passes include a mirrored view. The estimates are aligned at the bridge of the glasses and blended around the collar.

`tools/portrait_detail.py` adds curved relief to the eyelids, lips, collar and hair. Paired strands follow 33 curl guides traced from this photo. These details and the side surfaces are approximations from one view.

`tools/portrait.py` distributes points by surface area, using 3D distances and a finer spacing across the head. The original photo’s brightness plays no part in point placement, size or shading. Separate curves form the glasses. Each point records its normal, how much sky is visible and the highest obstruction in eight directions. The renderer uses these values to soften shadows as the cursor moves.

- `js/portrait.js` handles responsive placement, mouse tilt, light height and the turn into the About section.
- `js/cursor.js` shares the dot’s screen position with the light. `js/glass.js` generates the live lens effect for Chromium. Other browsers use a frosted highlight.
- `js/main.js` coordinates the scroll timeline, navigation, project reel and details panels.
- `js/particles.js` uses WebGL to project and light the point cloud. It draws 32,000 portrait points on larger displays and the first 14,000 on touch devices and small displays. Only the two active shapes are bound as inputs.
- `js/canvas-field.js` renders the 14,000-point tier in software if WebGL initialization fails.
- `js/shapes.js` decodes the binary files and generates the globe, helix, coil and contact frame.

The site serves the prepared shapes in `assets/data/`. No ML dependencies or inference are needed in the browser.

## Rebuild the shapes

The standard builder needs Python 3 with NumPy, SciPy and Pillow. If no local portrait geometry is available, the full build keeps the existing portrait.

```bash
python tools/build_shapes.py
python tools/build_shapes.py --only india
```

To re-estimate geometry, use an environment with PyTorch and [MoGe](https://github.com/microsoft/MoGe) installed and a local copy of the `Ruicheng/moge-2-vitl-normal` checkpoint.

```bash
python tools/estimate_portrait.py path/to/model.pt
python tools/build_shapes.py --only portrait
```

The intermediate geometry is saved in the ignored file `.preview/geometry.npz`. An aligned depth map with white representing the nearest points can also be supplied directly.

```bash
python tools/build_shapes.py --only portrait --depth face-depth.png --depth-scale 0.3
```

### Binary formats

Both formats use little-endian numbers and start with a four-byte magic value, a 32-bit point count and a 32-bit first-tier count.

- **VKP2** stores the portrait in 18 bytes per point. Three signed 16-bit coordinates are divided by 32,767. One unsigned byte stores sky visibility, two signed bytes store the normal’s x and y components, and one flag byte records negative normal z in bit 0 and the glasses material in bit 1. Eight unsigned bytes store the sine of the horizon elevation in 45° steps, starting at positive x and moving toward positive y.
- **VKS2** stores the remaining stipples. The header includes five additional floats for the x and y bounds and maximum absolute depth. Each eight-byte point contains two unsigned 16-bit positions, signed byte depth, unsigned byte tone and two signed bytes for the forward-facing normal’s x and y components.

## Credits

- India outline: [DataMeet maps](https://github.com/datameet/maps) (India composite boundary).
- India elevation: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (Terrarium; built from SRTM,
  ETOPO1 and other public sources).
- Geist and Geist Mono by the Geist Project Authors, SIL Open Font License (see `assets/fonts/`).
- Instrument Serif by the Instrument Serif Project Authors, SIL Open Font License (`tools/src/OFL.txt`).
- Layout and motion inspired by [Daniel Ingrassia's portfolio](https://ingrassiadaniel.it/).
- Lenis © darkroom.engineering, MIT licence (see `vendor/LICENSE-lenis.txt`).
