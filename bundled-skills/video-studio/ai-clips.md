# Clips made by an AI video model (Gemini, Google Flow, Grok, ...)

These models make a few seconds of realistic video, often with sound. IDEConnect turns those clips into a finished video.
They are the scarce part: every clip costs the user minutes and daily quota. Plan first, generate once.

## Who makes the clip

- **You can make video in this chat** (Gemini with a Google AI plan: 3 to 10 s; Grok): do it yourself, one clip per message.
  In Gemini the user may have to pick **Create video** first, and the chat is blocked until the clip is ready.
- **You cannot, or the app refuses**: do not pretend. Give the user each finished prompt in its own code block to paste into
  Google Flow (flow.google). Every account gets free credits there each day, enough for a few short clips; the app
  shows the cost before it starts. In December 2026 Google's help said a free account cannot make video in the Gemini app itself.
- Limits change. Trust what the app shows over this page.

## Steps

1. **Decide which scenes need it.** Use AI clips for what cannot be drawn: people, places, nature, a product in use. Usually
   the hook and 2 or 3 more shots. Titles, charts, app screens, logos and end cards come from overlays or `motion_render`: they
   are sharper, exact and cost no quota.
2. **Show a shot list** (number, what we see, seconds, prompt) and get a yes before the first clip.
3. **Write each prompt in this order**: shot size and camera move, subject, one action, place, light, style, sound, then format.
   `Slow push-in, medium shot. A baker in her 50s, grey bun, green apron, opens a steaming oven. Small stone bakery at dawn, warm side light. Realistic, shallow depth of field. Sound: oven door, quiet room, no music, no speech. No text on screen. Vertical 9:16, 8 seconds.`
   - One action and one camera move per clip. Two actions become a muddle.
   - **Same people and look in every clip**: repeat the description of the person, clothes, place, light and style word for word,
     or upload the same reference picture each time.
   - Say the format every time. The default is landscape.
   - Ask for "no text on screen" and "no music": spelling is unreliable, and music that restarts at each cut sounds broken.
     Titles, captions and one `sound_generate` track go over the whole edit instead.
   - No real people without their consent, no brands or characters the user has no right to.
4. **Bring it in.** Ask the user to click **Download** under the clip and to write "done". Then call `media_watch_downloads` with
   `kind: "video"`, `count` and `names`. It takes new videos of up to 20 s from Downloads, whatever they are called. Check
   `downloaded_as` in the answer: if that is not the clip, tell the user and do not use it.
5. **Look once**: `video_inspect` frames. Hands, faces and objects that change shape are common. Often the first or last second
   is bad and the middle is good: cut with `in` and `out` before asking for a new clip.
6. **Edit** in `project.video.json`: use the best 1.5 to 4 s of each clip and cut on movement. `mute` a clip under a voice-over, or
   keep its sound low with `volumeDb`. Give all clips one `grade`, so they look like one film. A landscape clip in a vertical
   video needs `focus` on the subject.
7. A shot must run longer? Ask the app to **extend** that clip, or use `speed: 0.7`. Do not put two similar clips in a row.

Leave the visible AI mark in the picture: never crop, blur or cover it to hide it. If a platform asks whether a realistic
video is AI-made, the user should say yes.
