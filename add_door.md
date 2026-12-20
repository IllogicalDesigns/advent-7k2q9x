---
name: add-door
description: Add or update a calendar door (3D room + flap) from one fisheye photo of the inside and one photo of the inside of the flap.
---

# Add a door

Inputs: `ROOM.jpg` (fisheye photo into the open door), `FLAP.jpg` (inside of the flap, notch on the right), and the door `id` from `data/doors.json` (door 1 is `k7x2`). Work in `doors/<id>/`. Don't commit unless asked.

## 1. Pick the room corners
Make a labelled grid so you can read pixel positions (scale 1000 px wide), and look at it:

    D=""; for x in 100 200 300 400 500 600 700 800 900; do D="$D line $x,0 $x,750 text $((x+2)),14 '$x'"; done
    for y in 100 200 300 400 500 600 700; do D="$D line 0,$y 1000,$y text 2,$((y-2)) '$y'"; done
    magick ROOM.jpg -resize 1000x -stroke red -fill yellow -pointsize 14 -draw "$D" grid.png

Note the corners of the back wall, then the near edges of the side walls, floor and ceiling (use the image edge where a wall is cut off; rough is fine).

## 2. Flatten each wall
For each wall, perspective-distort its quad to a rectangle. Corners are doubled to full-res if you read them from the 1000 px grid. Corner order (TL TR BR BL of the output):

| file | quad order | size |
|---|---|---|
| `room_back.webp` | back wall TL, TR, BR, BL | 800x640 |
| `room_left.webp` | outer-top, inner-top, inner-bottom, outer-bottom | 600x640 |
| `room_right.webp` | inner-top, outer-top, outer-bottom, inner-bottom | 600x640 |
| `room_floor.webp` | back-left, back-right, front-right, front-left | 800x600 |
| `room_ceiling.webp` | front-left, front-right, back-right, back-left | 800x600 |

    magick ROOM.jpg -virtual-pixel edge -distort Perspective "x1,y1 0,0  x2,y2 W,0  x3,y3 W,H  x4,y4 0,H" -crop WxH+0+0 +repage -quality 90 room_back.webp

"inner" = the edge touching the back wall, "outer" = nearest the viewer.

## 3. Flap
Crop `FLAP.jpg` to just the flap (drop fingers/background, keep the notch on the right edge) and save as `flap_inside.webp`. The outside of the flap is this door's patch of `models/box_front.webp` automatically (override with `flap_outside.webp`).

## 4. Publish the door
Add `doors/<id>/door.json` (a door with no `door.json` stays closed, so commit it on the day):

    { "title": "...", "text": ["story/riddle text"], "images": [], "model": null, "interact": false,
      "day": "December 2nd", "dayNum": 2,
      "story": { "id": "dec-02", "title": "2nd of December" },
      "items": [ { "name": "Riddle card A1", "front": "a1_front.webp", "back": "a1_back.webp" } ] }

Item pictures go in the same folder; `back` is optional (no turn-over). Optional `"room": {"back": "other.webp"}` renames textures.
Add the day's story pages under `data/books/story/` and a section in `data/books/story.json` (see `add_story_page.md`); `story.id` must match that section's `id`. `day` is the header its items get in Collected items, and `dayNum` sorts the days.

The first time a player opens the door, the flap swings open and a "You found…" panel lists every entry in `items` plus a "New story chapter" card from `story`. Until then its items show dimmed in Collected items. This is remembered per browser (`?reset` on the URL clears it). Nothing extra to add: it is driven by `items` and `story`.

## 5. Check
Serve (`python3 -m http.server 8765`), open `http://localhost:8765/#/door/<id>`. The room should show all five walls with the flap open on the right; click the flap to shut it. Re-do the corner picks if a wall looks warped.
