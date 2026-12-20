---
name: add-door-label
description: Label a calendar door by painting its day number onto the white orb in models/box_front.webp, matching the "1" already printed on door 1.
---

# Add a door label

The real calendar only labels door 1; the player labels the next door each day. Here that is a number painted onto the door's white orb in `models/box_front.webp`. The 3D box and every door front use this one photo, so nothing else needs changing. Don't commit unless asked.

Inputs: the day number `N`, and which door it is (the user usually marks it on a screenshot of the box front).

## 1. Find the door's cell
`models/box_front.webp` is 1803 x 1134 px, a 6 x 4 grid. Cell for column `c`, row `r` (both from 0, top-left) starts at:

    px0 = 80 + c*285      py0 = 85 + r*257      size 285 x 198

Known doors: 1 = (c5, r2), 2 = (c2, r2), 3 = (c0, r0), 4 = (c2, r0), 5 = (c5, r3), 6 = (c4, r2), 7 = (c1, r2), 8 = (c0, r3), 9 = (c2, r1), 10 = (c0, r2), 11 = (c2, r3), 12 = (c5, r0), 13 = (c4, r1), 14 = (c5, r1), 15 = (c3, r1), 16 = (c1, r3). The slot list in `buildPlaceholder()` in `main.js` gives the rest.

Look at the cell first to confirm it is the right door (symbols above the orb):

    magick models/box_front.webp -crop 285x198+PX0+PY0 +repage -resize 300% /tmp/cell.png

## 2. Find the orb
The orb sits near the bottom of the cell, centre about (+110, +165) from the cell's top-left, roughly 52 px across. It shifts a few px per door, so read it off the zoomed crop (divide zoomed coordinates by 3).

## 3. Paint the digit
Dark grey, DejaVu Sans, 36 pt, top-left anchored. Pick the offset so the digit is centred on the orb (for a single digit, offset about (-10, -17) from the orb centre; the previous labels were door 2 at +752+748, door 3 at +175+233, door 4 at +753+238, door 5 at +1608+1003 door 6 at +1322+748, door 7 at +469+749 and door 8 at +178+1005):

    magick models/box_front.webp -font DejaVu-Sans -pointsize 36 -fill '#3a3835' \
      -gravity NorthWest -annotate +X+Y 'N' -quality 92 models/box_front.webp

Several doors can be done in one call by chaining `-annotate`. For two-digit days use a smaller pointsize (about 30) and shift X left by ~8 so both digits sit on the orb.

## 4. Check
Crop the cell again at 300% and look: the digit should be centred on the orb, not spilling onto the sky. WebP is lossy, so repeated in-place edits degrade the box art: keep a lossless master (`real_photos/box_front_master.jpg`, gitignored), paint the label on that, then export with `magick real_photos/box_front_master.jpg -quality 90 -define webp:method=6 models/box_front.webp`. Redo from the git copy (`git checkout models/box_front.webp`) if it is off, since repeated annotation stacks digits. Then serve (`python3 -m http.server 8765`) and open the main page to see it on the box.
