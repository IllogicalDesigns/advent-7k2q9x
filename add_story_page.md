---
name: add-story-page
description: Add a story book section (like "1st of December") from photos of the book pages, with the text transcribed beside each.
---

# Add a story book section

Inputs: one photo per book page for the day, in reading order. Don't commit unless asked.

## 1. Resize and file the photos
One folder per section under `data/books/story/` (e.g. `dec-02`):

    mkdir -p data/books/story/dec-02
    magick photo1.jpg -resize 1600x -quality 82 data/books/story/dec-02/page1.webp

Name them `page1.webp`, `page2.webp`, ... in reading order. A page of text comes first and an illustration-only page (such as a spaceship sheet) after it.

## 2. Transcribe the text
Read each photo and type the text out (no OCR tool is installed). Keep the author's wording, punctuation and curly quotes. Photos often overlap with the next page, so transcribe each page's text only once. Flag anything unclear to the user (for example a name hidden behind a drop cap). A page with no readable text gets no `text`.

## 3. Add the section to `data/books/story.json`
Append to `sections` (a section appears as a tab; unlisted days stay hidden until you commit them):

    { "id": "dec-02", "title": "2nd of December",
      "pages": [
        { "images": ["dec-02/page1.webp"], "text": ["paragraph one", "paragraph two"] },
        { "images": ["dec-02/page2.webp"] }
      ] }

- Each page shows its photo on the left and the text on the right (stacked on a phone). A page with only `images` shows the photo alone.
- One string per paragraph. A string starting with `## ` renders as a heading.
- Image paths are relative to `data/books/story/`.
- The Introduction is the same, with `"id": "intro"`.

## 4. Check
Serve (`python3 -m http.server 8765`), open `http://localhost:8765/#/book/story`, click the new tab, and step through the pages with Prev/Next. Check the transcription against the photo.

If the day's door has contents, also follow `add_door.md` and `add_collected_item.md`.
