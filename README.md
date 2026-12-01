# Vishal Karun: portfolio

Personal portfolio of **Vishal Karun**, full-stack developer and B.Tech CSE (AI & ML) student at VIT Bhopal.

The whole page is one particle field that reshapes itself as you scroll: my portrait, a globe, a map of India
pinned on Bhopal, the destroyer silhouette for my Mazagon Dock internship, a double helix, a coil behind the
project reel, a "4th" for the Canara Bank hackathon, and finally a frame around the contact email.

## Stack

- Plain HTML, CSS and JavaScript (ES modules). No framework and no build step.
- A hand-written WebGL point renderer (`js/particles.js`): one vertex shader morphs ~24,000 points between
  shapes, with per-particle delays, swirl between shapes, pointer repulsion and a glow.
- Shapes are sampled at load time from images, SVG paths, text and map data (`js/shapes.js`).
- [Lenis](https://github.com/darkroomengineering/lenis) for smooth scrolling (vendored in `vendor/`, MIT).
- Geist, Geist Mono and Instrument Serif from Google Fonts.

## Structure

```
index.html            markup for every section
css/style.css         design tokens, fluid type, layout, reveals
js/data.js            projects and links: edit this to update the site
js/main.js            preloader, scroll timeline, project reel, detail panel, cursor
js/shapes.js          particle shape builders
js/particles.js       WebGL renderer
assets/img/           portrait source, project screenshots, social image, favicon
assets/data/india.json simplified India outline used for the map
vendor/               Lenis
```

## Run locally

Any static server works:

```bash
python -m http.server 5173
```

Then open http://localhost:5173.

## Update content

- Projects, links and copy for the project panels: `js/data.js`.
- Experience, toolkit, awards and certifications: the matching section in `index.html`.
- Résumé: replace `assets/Vishal_Karun_Resume.pdf`.

## Deploy on GitHub Pages

Settings → Pages → Build and deployment → Deploy from a branch → `main` / root.

## Credits

- India outline: [DataMeet maps](https://github.com/datameet/maps) (India composite boundary).
- Layout and motion inspired by [Daniel Ingrassia's portfolio](https://ingrassiadaniel.it/).
- Lenis © darkroom.engineering, MIT licence (see `vendor/LICENSE-lenis.txt`).
