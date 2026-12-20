# Advent Box

Interactive 3D advent-calendar escape room. Static site (three.js, no build step) for GitHub Pages.

## Run locally
    python3 -m http.server 8000   # then open http://localhost:8000

## Your box model
Export `models/box.glb` from Blender. Name each door object `door_<id>` using the ids in
`data/doors.json` (e.g. `door_k7x2`). Until the file exists a placeholder box is shown.

## Publishing a door
Create `doors/<id>/door.json` and commit it on the day. Doors with no `door.json` stay closed,
so nothing is spoiled in the repo.

    {
      "title": "...",
      "text": ["paragraph", "paragraph"],
      "images": ["photo1.webp"],          // files in the same folder
      "model": "item.glb",               // optional 3D viewer
      "interact": false,                 // true = load doors/<id>/interact.js
      "item": { "name": "Brass key" }    // shows in "Collected items"
    }

### Custom interactive bits
Set `"interact": true` and add `doors/<id>/interact.js`:

    export default function ({ container, viewer, THREE, base, meta }) {
      // container: a div under the text; viewer: { scene, camera, renderer, controls, model } or null
      // return a cleanup function (optional)
    }

## Deploy
Push to GitHub, then Settings → Pages → Deploy from branch → `main` / root.
