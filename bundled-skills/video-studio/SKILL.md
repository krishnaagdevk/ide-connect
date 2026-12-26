---
name: video-studio
description: Make or edit a video about anything like a director - storyboard, voice-over, drawn people and places, original music, cuts, captions, checks. Use first for any reel, ad, story, explainer, tutorial, code demo, montage or vlog, and for any footage to edit.
---

# video-studio

Two jobs: **A. create** a video from nothing, **B. edit** footage. Both end with section C. Work step by step, call one
tool at a time, and read what it returns before the next call. If video_open was not called yet, call it now: it lists the
tools. **Never write your own renderer, player, voice, mixer or caption script, and never record a page in another way.**
These tools already do that, in time with the voice, and a home-made one costs hours and looks worse.

**Style.** If use_skill lists a brand skill for this project, or there is a style guide, it decides colours, logo and words.
Otherwise choose a look that suits this topic and viewer: an accent, a bright and a dark colour, music, places, voice.
Do not repeat the look of the examples below. When the user wants to keep a look, save it with `create_file` as
`.ideconnect/skills/<name>-brand/SKILL.md`: a header with `name` and `description` between `---` lines, then colours, font,
logo file, voice, music style, tone, and what never to do. Every later chat finds it with use_skill.

## A. Create

1. **Brief.** Settle in one message: goal, viewer, length (15 to 30 s), language, 9:16 or 16:9, call to action. Offer
   defaults. Never invent customers, prices, numbers or results; label examples as examples.
2. **Storyboard.** 5 to 8 scenes. Show it as a table (scene, what we see, what we hear) and ask for a yes.
   - Scene 1 is the hook: a problem, a question or a surprise, readable without sound, in under 2 s.
   - One idea per scene, 1.5 to 4 s. Every scene changes something: place, person, size of the shot.
   - Order: hook, problem, turn, proof (one or two scenes), payoff, end card of about 2.5 s with the call to action.
   - Lines are spoken language: short words, 5 to 10 words per scene. Let a person do something; do not only show text.
3. **`video_storyboard`** with the scenes. It speaks the lines, times every scene to its voice and to the beat, and
   writes `storyboard.js` and an animatic. `aspect`: 9:16 reels and shorts, 16:9 YouTube, 1:1 feed. 
   Give every scene a `look` (place, who, title, emoji, mood) and describe the people once in `cast`: those scenes draw
   themselves at once, with moving people and places. A last scene with `look.pill` is an end card. US English:
   `en-US-AndrewNeural`, `en-US-AvaNeural`; UK: `en-GB-RyanNeural`, `en-GB-SoniaNeural`; Indian English: `en-IN-NeerjaNeural`, `en-IN-PrabhatNeural`; Hindi:
   `hi-IN-SwaraNeural`, `hi-IN-MadhurNeural`. Pass the same `bpm` as the music style: upbeat 116, corporate 104, calm 80,
   cinematic 90, lofi 78, tech 122, indian 108, christmas 122.
4. **`sound_generate`**: music with the length of the video, `drop` at the start of the turn, `ending` at the start of
   the end card, and the effects `whoosh`, `pop`, `ding`. `tune` is a melody of your own; never copy a song
   that is under copyright.
5. **Draw.** `index.html` is there and shows every scene that has a `look`. That is the first version, not the film: add a
   function of your own (section D) for the hook, the turn and the proof, at least 3 scenes, so that the picture *shows*
   what the line says: the apple falls on his head, the arrow comes on the word "down", the moon goes round. Before you
   write the first one, read a finished page: `use_skill` with name `video-studio` and file `example.html`.
6. **`motion_still`** with one time in the middle of every scene, plus 0.3. Look, fix, look again. Do not record
   before every scene is right. It costs seconds; recording costs minutes.
7. **`motion_render`** all of it at 30 fps, `width` and `height` as in the storyboard.
8. In `project.video.json`: `"clips": [{"src": "media/<recording>.mp4"}]`, `"overlays": []`, keep `captions` and the voice
   in `audio.tracks`, add `"music"`, `"musicDb": -14` (lower, to -20, if the user finds the voice hard to hear), and effects as more tracks (`"db": -12`; a whoosh 0.15 s before a
   cut). On the end card, captions repeat the text: write the line there without `say`, or keep it short.
9. Section C.

**Realistic people, places or products?** The user asks for AI video, Gemini, Veo, Omni, Flow or Grok clips, or a scene cannot be
drawn: read `use_skill` with name `video-studio` and file `ai-clips.md`, then put those clips in the edit next to drawn scenes.

### What kind of video

| Kind | Shape |
| --- | --- |
| Ad, product | problem, product in use, one proof, call to action |
| Explainer, "how it works" | question, everyday comparison, 3 steps, answer in one line |
| Code or app demo | the result first, then `Code` and `Browser` in 3 steps, the result again; real code only, tested if you can |
| List ("5 tips") | the promise, one tip per scene with a number and an `Emoji` or person, the best one last |
| Story | someone wants something, it goes wrong, it turns, how they feel now |
| Numbers, news | the most surprising number with `Counter`, why, what it means; say where each number is from |
| Greeting, invitation | who and why, the mood of the day, date and place on screen for 3 s |

## B. Edit footage

**Without speech** (travel, event, product, sport, gameplay): `video_inspect` frames of every file, note the best 1 to 3 s of
each. `sound_generate` music first; a beat is 60 / bpm seconds. In `project.video.json` give every clip a length of 1, 2 or 4
beats at the finished speed, a wide shot first, then closer ones, never two alike in a row, the best shot on the `drop`. Use
`speed: [1, 0.4]` on one highlight, `zoom: [1, 1.12]` on still shots, `fx: ["flash"]` on the drop, one `grade` for all, `mute`
when the sound is bad. Two or three short titles, then section C.

**Screen recording**: zoom to what matters with `zoom` and `focus`, speed up waiting (`speed: 3`), a voice line per step with
`tts_generate`, captions on.

**Someone talking**:


1. `video_inspect` probe and frames: where is the face, does the place change, is the light good?
2. `video_transcribe` with a `hint` that holds brand names and special words.
   When two languages are mixed (Hinglish), recognition invents English for the Hindi part: lines that make no sense are
   a sign. Transcribe again with a hint that holds typical words ("business grow karna hai, nahi, mein, aur"), compare,
   and ask the user about what stays unclear.
3. **`video_rough_cut`.** It removes pauses, fillers and repeated takes, reframes on cuts and turns captions on.
4. **Be the editor.** Read the clips as a story. Start with the strongest line, not with "hello". Drop detours, weak
   repeats and unfinished sentences: call it again with `use` (the ids you keep, in order) and `replace: true`. Aim for 15 to 45 s. Tell the user what you left out.
5. Words in `check_these_words` are probably misheard. Fix them in `words/*.json` when the right word is certain from
   the context; otherwise ask. Never put words in someone's mouth.
6. Polish. `video_rough_cut` already adds a small push on cuts, soft shade behind text and cleaner sound. Pass it
   `keywords` (strong words, larger in the captions), `logo` and `end` (`{"line": "Your business, our technology.", "pill": "Apps · Websites"}`).
   A logo that is SVG: show it in a small page and `motion_still` it with `save`, which makes a transparent PNG.
   Then add to `overlays`, always with `"on"`: the spoken word on which it appears. It stays right when you cut again.
   - Things that are listed: one pill for each, at most 6, `{"pill": true, "icon": "✓", "text": "WEBSITES", "on": "websites", "for": 2.5, "pos": "top", "anim": "pop"}`. They arrange themselves in rows. Let them end together.
   - The 2 to 4 strongest words, never more: `{"small": "YOUR BUSINESS", "text": "SORTED", "on": "sorted", "for": 1.6, "pos": "top", "anim": "pop"}`.
     One of them in the first 2 s is the hook. A title and pills never at the same time.
   - B-roll where the words name a thing, `sound_generate` music at `musicDb` -16 to -18, a whoosh on 1 or 2 big cuts.
7. Section C. Cuts inside one take need no transition; use `fade` only when time or place changes.

## C. Finish

- `video_render` draft, `video_inspect` **qc** on the draft, look at every frame, fix, repeat.
- Ask the user to watch and listen: you cannot hear it. Then render `final` and run qc again.
- Places at 9:16 (fractions of the height): logo 0.05, titles 0.10 to 0.24, faces 0.25 to 0.62, captions 0.70. Below 0.80
  and the right 12 % are covered by the app's buttons.
- At most: logo, one graphic, captions. Two fonts, one accent colour. Text stays at least 0.4 s plus 0.25 s per word.
- Nothing on a face, ever: look at every frame for it. If a face is high in the picture, move the text or the `focus`.
- Never change source files. Never use music, faces or logos the user has no right to.

## D. Drawing with /studio

```html
<!DOCTYPE html>
<meta charset="utf-8">
<body>
<script type="module">
import board from "./storyboard.js";
import { play, Backdrop, Person, Words, Title, Text, Phone, Bubble, Code, EndCard, put, lerp, ease } from "/studio/index.js";

const SAM = { skin: 4, hair: "curly", woman: true, outfit: "hoodie", top: "#E4572E", glasses: true };

play(board, {
  theme: { accent: "#E4572E", bright: "#FFC857", ink: "#14213D" }, // the colours of this video
  scenes: {
    // Every function returns SVG text. t = seconds since the scene began, s.d = its length.
    hook: (t, s) =>
      Backdrop("room", { t, colors: ["#22304F", "#40557F"] }) +
      Title(t, "Lost again?", { small: "Your files" }) +
      put(lerp(t, [0, 0.5], [1300, 780], ease.out), 1000, Phone(put(-150, -250, Bubble("Where is it?")))) +
      Person({ ...SAM, x: 380, y: 950, s: 1.3, t, talk: s.talk, smile: 0.1, brow: 1, gx: 6 }),
    how: (t, s) => Backdrop("grid", { t }) + put(540, 850, Code(t, "backup ~/photos\n# done in 4 s", { title: "terminal" })),
    end: (t) => EndCard(t, { logo: Text("Your Name", { x: 0, y: 0, size: 110 }), line: "Never lose a file.", pill: "Try it today" }),
  },
  // Above all scenes, T = seconds in the video:
  over: (T, s) => (s.id === "end" ? "" : Text("YOUR NAME", { y: 130, size: 40 })),
});
</script>
```

- **Person** (one object). Describe anybody: `skin` 1 (light) to 6 (deep), `hair` `short`, `long`, `curly`, `bun`, `bald`,
  `hairColor` `black`, `brown`, `blonde`, `red`, `grey`, `white` or a colour, `woman`, `beard`, `glasses`, `outfit` `tee`, `hoodie`,
  `shirt`, `suit`, `doctor`, `apron`, `kurta`, `coat` (a gentleman of 1700), `top` (colour of the clothes). Keep one constant per character, so they look the same in every
  scene, and choose people who fit the viewer. Or a ready Indian character by `who`: `meera` (sari), `arjun` (beard, apron),
  `gurpreet` (turban, white beard), `zoya` (kurta), `kavya` (curls, blazer); `cloth: 120` turns the colour of their clothes.
- Placing and acting: x, y is the point between the eyes; at `s` = 1 the head is 200 wide, from y - 140 to y + 135, and the body
  goes down 1000. `talk: s.talk` moves the mouth with the voice, but only for the one who speaks: give others `talk: 0`. `smile`
  -1 to 1, `brow` 1 is worried, `gx`/`gy` -8 to 8 is where they look, `tilt`, `sleep: true`. `arms: ["wave", "point-left"]`:
  `wave`, `up`, `chest`, `point`, `hold`. Two people with the same description need different `id`.
- **A whole scene in one call**: `Scene(t, s, {place, person: SAM, title, small, emoji, art, mood, side})` stages it for 9:16 and 16:9; `art` is your own SVG.
- **Places**: `Backdrop(kind, { t, colors: [top, bottom], floor })` fills any picture size. Places `room`, `office`, `city`, `nature`,
  `stage`, `space`, `night`, `village`, `sea`, `desert`, `classroom`; patterns `gradient`, `dots`, `grid`, `waves`, `blobs`, `burst`. Change place or colours when the mood turns.
- **Things** (one object): `Bot{x,y,s,t}`, `Box{x,y,w,h,t,open,lid}`, `Tree{x,y,s,t}`, `Shelves{kind,y0,rows,gap}` (`kind` `saree`, `cafe`,
  `kirana`; 1080 wide), `Cursor{x,y,s}`, `Glow{x,y,r,c}`, `Rays{x,y,t,o}`, `Confetti{t,at,x,y,n}`, `Sparkles{t}`, `Snow{t}`, `Lights{y,t}`,
  `Toran{y,t}`, `Garland{y,t}`, `Star{x,y,r,c,c2,t}`, `Night{t}`, `Bell`, `Holly`, `Cane`, `Sleigh{t}`.
  For stories: `LeafTree(t, {fruit: "#E0352B"})` (origin at its foot), `Apple()`, `Globe(t, {r})`, `Orbit(t, moon, {rx, ry, period})`, `Book(t, {at})`,
  `Walker(t, {s, walk, dir, top, dress})` (a small whole person who walks; you move x), `Hills([0.6, 0.5], colour)`.
  For products: `Panel(t, w, h, content, {title, status})` (app window), `Laptop(w, h, content)`, `Tile(w, h, person, {name, on})` (video call),
  `Say(w, h, text, {tag})`, `Keys(t, at, ["Ctrl", "K"])`, `Pill(text)`, `Meter(t)`, `Shield()`, `Cloud(text)`, `Label(text, {x,y,size})`.
  To explain: `Arrow(t, x1, y1, x2, y2, {at, bend})` draws itself, `Stamp(t, "FREE", {at})`, `Strike(t, w, {at})`, `Mark(true)` tick or cross,
  `Signs(t, "?", {w, h})`. `slide(t, at, from)` is an offset that glides to 0. All drawn around 0,0: wrap them in `put`.
- **SVG files** (made in this chat, or a drawing the user has): save it as `media/hero.svg` with a `viewBox`, and give every part that should move
  an `id` (arm, head, wheel, sun). Above `play(...)`: `const hero = Svg("media/hero.svg");`, in a scene
  `hero(540, 900, {w: 700, draw: t / 0.8, parts: {arm: {rot: 14 * Math.sin(t * 5), from: "50% 100%"}, sun: {y: -60 * t}}})`. `draw` 0 to 1 draws its lines
  and then fills them. A picture that only slides in is a slide show: move at least two parts, and let the camera (`put` with `s`) move too.
  Anything else: `Emoji("🚀", {x,y,size})` (move it with `put`), your own SVG shapes, or pictures from image_generate with
  `Photo(t, "media/x.jpg", {d, shade, x, y, w, h, r})`, which moves slowly closer.
- **Text and screens**: `Words(t, text, {y,size,gap,times,hot: [1]})` brings in word by word; `Counter(t, 0, 95, {after: "%", y})`;
  `List(t, [...], {y, numbers, times})`; `Line(t, [3, 5, 9], {w,h})` with 0,0 at the bottom left; `Text(text, {x,y,size,max,lines,color,align})` wraps and shrinks to fit; `Title(t, big, {small,at,y})`;
  `Toast(t, text, {at,y})`; `Bars(t, [["Mon", 3]], {w,h,at})`; `EndCard(t, {logo,line,pill,bg,accent})`. Drawn around 0,0, so
  wrap them in `put(x, y, ..., {s, rot, o})`: `Code(t, source, {w,h,title,speed})` types code; `Card(w,h,content)`, `Browser(w,h,content,{url})`, `Phone(content)`,
  `Bubble(text,{side,max})`.
- **Motion**: `pop(t, at)` springs from 0 to 1, `lerp(t, times, values, ease.out)`, `s.at("word")` is when that word is spoken.
  Use only `t`: no timers, no `Math.random()` (`rnd(i)` instead).
- A logo file: `Logo("media/logo.svg", {x: 390, y: 90, w: 300, h: 56, color: "#fff"})` recolours it; leave out `color` to keep its own.
  With a logo at the top of a 9:16 picture, keep a `Title` at y 370 or lower.
- Positions are pixels of the picture: 1080x1920, 1920x1080 or 1080x1080, also in `theme.w` and `theme.h`. In 16:9 put people at
  one side (x 450, y 520, s 1.1) and text or screens at the other (x 1300); captions sit at y 860 to 990.
- Good staging: people large (s 1.2 to 1.6) and off centre, looking at what matters; something moves in every second; the
  important thing appears on the word that names it; in 9:16
  nothing under the captions at y 1270 to 1420.

Other looks (3D, charts, maps, paper, neon): `use_skill explainer-video`. Both libraries work in one page.
