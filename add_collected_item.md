---
name: add-collected-item
description: Add an item (single picture, or card with front and back) to the Collected items page.
---

# Add a collected item

Items belong to the door they are found behind. Work in `doors/<id>/` (door 1 is `k7x2`). Don't commit unless asked.

## 1. Add the pictures
Put the photos in `doors/<id>/`. Crop to the item and convert to jpg, e.g.:

    magick photo.png -quality 90 doors/<id>/<name>.jpg

Use the photo as taken (don't rotate unless the user asks). Landscape cards sit best; the tile is 3:2 and the picture is fitted inside it.

## 2. Add it to `doors/<id>/door.json`
Append to the `items` list (create it if missing). Items appear in the order listed, and only once the door's `door.json` is published.

**Single picture** (default, e.g. a coaster) has no turn-over:

    { "name": "Strange item: coaster", "front": "coaster.jpg" }

**Front and back** (e.g. a riddle card) taps to flip:

    { "name": "Riddle card A1", "front": "a1_front.jpg", "back": "a1_back.jpg" }

The front is the side the player reads, the back is the card back (the red "Riddle Card" side). The caption adds "(tap to turn over)" automatically when `back` is set.

## 3. Check
Serve (`python3 -m http.server 8765`) and open `http://localhost:8765/#/inventory`. Confirm the tile shows, the caption is right, and a front/back item flips on tap.

Notes:
- The "Decoder table" tile is built in and always first. Don't add it to a door.
- A legacy `"item": {"name": "..."}` (no pictures) shows as a plain link to the door; prefer `items`.
