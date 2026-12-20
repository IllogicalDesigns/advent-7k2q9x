---
name: add-collected-item
description: Add an item (single picture, or card with front and back) to the Collected items page.
---

# Add a collected item

Items belong to the door they are found behind. Work in `doors/<id>/` (door 1 is `k7x2`). Don't commit unless asked.

## 1. Add the pictures
Put the photos in `doors/<id>/`. Crop to the item and convert to WebP, e.g.:

    magick photo.png -auto-orient -quality 90 doors/<id>/<name>.webp

Use the photo as taken (don't rotate unless the user asks). Landscape cards sit best; the tile is 3:2 and the picture is fitted inside it.

## 2. Add it to `doors/<id>/door.json`
Append to the `items` list (create it if missing). Items appear in the order listed, and only once the door's `door.json` is published.

**Single picture** (default, e.g. a coaster) has no turn-over:

    { "name": "Strange item: coaster", "front": "coaster.webp" }

**Front and back** (e.g. a riddle card) can be turned over in the enlarged view:

    { "name": "Riddle card A1", "front": "a1_front.webp", "back": "a1_back.webp" }

The front is the side the player reads, the back is the card back (the red "Riddle Card" side). Tapping a tile enlarges it; with a `back` set, a "Turn over" button appears in the enlarged view.

## Grouping
Collected items are grouped under headers. Items sit under their door's `"day"` (set in `door.json`, e.g. `"day": "December 1st", "dayNum": 1`), days sorted by `dayNum`. Things the players have from the start and that are not behind a door (decoder, story book, help book) go in the first group, **Game materials**: give the item `"category": "game"`. Game materials are never dimmed and are left out of the "You found…" panel.

    { "name": "Help book", "front": "help_front.webp", "back": "help_back.webp", "category": "game" }

## 3. Check
Serve (`python3 -m http.server 8765`) and open `http://localhost:8765/#/inventory`. Confirm the tile shows under the right header, and that a front/back item enlarges and turns over.

Notes:
- Optional `"tableSize": 1.4` on an item scales it on the Table page (default 1).
- The "Decoder table" tile is built in and always first. Don't add it to a door.
- A legacy `"item": {"name": "..."}` (no pictures) shows as a plain link to the door; prefer `items`.

## Story page (automatic)
Every door with a `story` also gets its story book's illustration page (`data/books/story/<id>/page2.webp`, the back of the story page) as a collected item named "Story page: <title>", placed on the table too. Nothing to add. Set `"storyPage": false` in `door.json` if the door already lists its own photo of that page (doors 1, 2 and 4 do).
