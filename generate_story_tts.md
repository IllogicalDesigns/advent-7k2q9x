---
name: generate-story-tts
description: Generate narration WAV for a story section by calling the user's running Unsloth Studio (Qwen3-TTS-12Hz-1.7B-VoiceDesign) over its local API, then hand off to add_story_audio.md.
---

# Generate story narration with Unsloth Studio TTS

Inputs: a section already in `data/books/story.json` (see `add_story_page.md`). Output: `book_audio/dec_N.wav` (gitignored). Then follow `add_story_audio.md` to convert it to m4a and wire it up. Don't commit unless asked.

The user runs Unsloth Studio (the desktop AppImage, `which unsloth` -> `~/.local/bin/unsloth`) with the model `Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF` (Q8_0) loaded. Don't pip install qwen-tts or download models yourself: use the running server.

## 1. Check the server and model
    curl -s localhost:8888/api/health            # "healthy"
    curl -s localhost:8888/v1/status | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['active_model'], d['audio_family'])"

Expect `audio-cpp/audio.cpp-gguf/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF qwen3_tts`. If Studio is not running or another model is loaded, ask the user to start it / load that model in the Studio UI. (Port 8888; `/v1/audio/speech` needed no auth token here. If it ever returns 401, ask the user for an API key.)

## 2. Voice settings (the user's standard)
`instructions` (voice design prompt):

    A warm, deep older male voice with a smooth, lightly textured sound—kind and reassuring, like a gentle storyteller. Speak quietly at an easy pace, with relaxed phrasing and soft volume. Add subtle dry humor and a touch of wonder, but keep every line friendly and unhurried. No booming, shouting, forceful emphasis, or sharp changes in volume.

Also send `"audio_options": {"voice_id": "eric"}` and `"language": "English"`. Reuse these for every day so the voice stays consistent. Each take uses a new random seed; add `"seed": N` to `audio_options` if you need to reproduce one.

## 3. Build the text
Narrate only the story paragraphs: skip the "Please turn the page. Now open door N!" and "Behind you will find: ..." lines (the last two entries of a day's `text`). Join the paragraphs with a blank line. Take them from `story.json` so the narration matches the book.

## 4. Generate
Write the JSON with Python (handles quotes/curly quotes), then POST it:

    python3 - <<'EOF' > /tmp/req.json     # use the scratchpad dir instead of /tmp
    import json
    d = json.load(open('data/books/story.json'))
    sec = [s for s in d['sections'] if s['id'] == 'dec-03'][0]
    text = "\n\n".join(sec['pages'][0]['text'][:-2])      # drop the 2 footer lines
    print(json.dumps({
      "input": text,
      "instructions": "<voice prompt from step 2>",
      "language": "English",
      "audio_options": {"voice_id": "eric"}}))
    EOF
    mkdir -p book_audio
    curl -s -o book_audio/dec_3.wav -w "%{http_code}\n" -H 'content-type: application/json' \
      -d @/tmp/req.json localhost:8888/v1/audio/speech --max-time 580

- Returns a WAV directly. Check `ffprobe -v error -show_entries format=duration -of csv=p=0 book_audio/dec_3.wav`: about 0.4 s per word (Dec 3's ~140 words gave 53 s), and generation takes far less than real time on the RTX 3080. A tiny/empty file means failure: `head -c 300` it to read the JSON error.
- Long texts are chunked server-side (`text_chunk_size` default 8192), so a whole day goes in one request. For the long Introduction, generate per page into `intro_1.wav`, `intro_2.wav`, ... and join them as in `add_story_audio.md`.
- A quick 1-sentence test first is cheap if unsure the server works.
- Listen-check is the user's job: tell them where the WAV is and that they can regenerate if the take sounds off (re-run for a new seed).

## 5. Hand off
Continue at step 2 of `add_story_audio.md` (ffmpeg to `data/books/story/dec-0N/dec_N_narration.m4a`, then add `"audio"` to the section in `story.json`).
