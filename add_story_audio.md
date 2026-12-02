---
name: add-story-audio
description: Add a narration audio player to a story book section (e.g. "1st of December", "Introduction") from WAV recordings.
---

# Add narration audio to a story book section

Inputs: one or more WAV files in `book_audio/` (gitignored, so the raw WAVs stay local) for one section. Don't commit unless asked.

## 1. Check which clip is which
Filenames can be mixed up. Compare each clip's length (`ffprobe -v error -show_entries format=duration -of csv=p=0 file.wav`) with the section's text, and compare file sizes against the other WAVs to catch duplicates or renamed files. Ask the user if unsure.

## 2. Convert to web audio
Mono AAC in an `.m4a` (plays in every browser; ~64 kbps is plenty for speech, about 1.3 MB per 2.5 minutes). Save it in the section's folder under `data/books/story/`:

    ffmpeg -i book_audio/dec_2.wav -ac 1 -c:a aac -b:a 64k -movflags +faststart data/books/story/dec-02/dec_2_narration.m4a

Naming: `dec_N_narration.m4a` for a day, `intro_narration.m4a` for the Introduction.

If the narration comes in several parts (e.g. `intro_1.wav`, `intro_2.wav`, `intro_3.wav`), join them in order into one track:

    ffmpeg -i intro_1.wav -i intro_2.wav -i intro_3.wav -filter_complex "[0:a][1:a][2:a]concat=n=3:v=0:a=1" -ac 1 -c:a aac -b:a 64k -movflags +faststart data/books/story/introduction/intro_narration.m4a

Change `n=` and the inputs to match the number of parts. To add a late part, rerun with all parts and overwrite the file.

## 3. Point the section at it
In `data/books/story.json`, add `"audio"` to the section, path relative to `data/books/story/`:

    { "id": "dec-02", "title": "2nd of December", "audio": "dec-02/dec_2_narration.m4a", "pages": [ ... ] }

`book-view.js` shows a player under the tabs for any section with `audio`. It doesn't reload when pages are flipped, so it keeps playing, and it pauses when the reader leaves the book or switches tab. No code changes are needed.

## 4. Check
Serve (`python3 -m http.server 9999`), open `http://localhost:9999/#/book/story`, click the tab, press play and flip pages. Confirm it keeps playing and the length matches the source.
