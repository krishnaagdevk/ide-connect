---
name: explainer-video
description: 132 ready looks for special scenes - 3D, animated charts, maps, paper, neon, countdowns. Load video-studio first for the video itself (story, voice, people, SVG drawings, music); add this for a look it does not have.
---

# explainer-video

You write one HTML page that draws every frame from the time `t`. `motion_render` records it frame by frame, without
internet. The animation library and three.js are already there: import them, do not copy them.

## Steps

1. **Agree on the plan in one message:** topic, length, 16:9 or 9:16, voice-over or not, style. Suggest defaults.
2. **Pick a style:** read `styles/INDEX.md`, choose the two or three that fit, read their `STYLE.md`, then read
   `styles/<name>/demo/index.html` of the winner for working code. Match the style to the topic, not to habit.
3. **Script first.** One idea per scene, about 2.5 spoken words per second. Read `references/retention-hooks.md` for the
   opening and `references/director-playbook.md` for staging. Check facts and numbers; never invent data.
4. **Voice-over before animation:** `tts_generate`, then time the scenes to the word times it writes in `words/`.
5. **Write the page** as `explainer/<topic>.html` in the video project folder.
6. **Record a short test** (2 to 3 seconds) with `motion_render` and look at it with `video_inspect` frames. Fix
   it, then record all of it. A page can be at most 60 seconds long: record longer videos scene by scene.
7. **Finish in `project.video.json`:** the recorded clip, the voice track, quiet music, sound effects on the cuts, and
   `lufs: -14`. Render a draft, look at frames of every scene, ask the user, then render the final.

## Page template

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>
</head>
<body>
<script type="module">
import { ExplainerStage } from "/core/runtime/stage.js";
import { sceneWindow, spring, Easing } from "/core/runtime/motion.js";
import { drawPaperBackground, drawBarChart } from "/core/runtime/primitives.js";

const st = new ExplainerStage({ title: "Rent and pay", duration: 6, bg: "#F5F0E6" });

st.start((t) => {
  const { ctx, W, H, safe } = st;
  drawPaperBackground(ctx, W, H);
  const intro = sceneWindow(t, 0, 3);
  if (intro.active) {
    st.drawText("Rent doubled.", safe.left, H * 0.4 + 40 * (1 - spring(intro.localT)), {
      size: st.isPortrait ? 120 : 150, weight: 900, color: "#1F1D1A", alpha: intro.alpha, maxWidth: safe.w,
    });
  }
  const chart = sceneWindow(t, 3, 6, 0.35, 0);
  if (chart.active) {
    const box = { x: safe.left, y: H * 0.3, w: safe.w, h: H * 0.4 };
    const items = [{ name: "Pay", value: 18, color: "#2563EB" }, { name: "Rent", value: 100, color: "#FF3B00" }];
    drawBarChart(ctx, st, box, items, Easing.easeOutCubic(Math.min(1, chart.localT / 1.2)));
    // The library's own chart labels are too small for phones, so draw them here
    items.forEach((it, i) => st.drawText(`${it.name} +${it.value}%`, box.x + (box.w * (i + 0.5)) / items.length, box.y + box.h + 70, {
      size: 56, weight: 800, color: "#1F1D1A", align: "center",
    }));
  }
});
</script>
</body>
</html>
```

The page is always 1920x1080 or 1080x1920. Record it with exactly `width: 1920, height: 1080` or
`width: 1080, height: 1920`; the matching layout is chosen by itself, so check `st.isPortrait` for positions.

## Library

Read a file with `use_skill`, name `explainer-video`, file `core/runtime/<name>.js`, when you need its options.

| File | What it draws |
| --- | --- |
| `stage.js` | `ExplainerStage`: `drawText`, `drawParagraph`, `drawChip`, `drawCaptions`, `useCamera`, `safe`, `isPortrait` |
| `motion.js` | `Easing`, `spring`, `stagger`, `sceneWindow`, `remap`, `createRng`, `noise2D`, `formatCompact` |
| `primitives.js` | backgrounds, cards, line, bar, candle and donut charts, world map, routes, pins, windows, stamps, flow lines |
| `cinema.js`, `cinema-fx.js` | cut transitions, styled captions, glass cards, light, dust, beat camera |
| `sketch-fx.js` | chalk, marker, stick figures, paper cut-outs, polaroids, red yarn |
| `physical-world.js` | lit 3D rooms, landscapes and materials, large type, quiet captions |
| `three-helpers.js`, `shaders.js` | three.js scenes, laptop and phone models, shader backgrounds |

Three.js add-ons available: `RoundedBoxGeometry`, `RoomEnvironment`, `MarchingCubes`, `BufferGeometryUtils` under
`/node_modules/three/examples/jsm/`.

## Quality rules

- Draw only from `t`. No `Math.random()`, `Date` or state kept between frames: use `createRng(seed)`.
- Keep all text inside `st.safe`, at least 40 px high on 9:16 (28 px on 16:9), with strong contrast. Chart helpers draw 20 px labels: draw your own. Nothing may overlap.
- One main phrase or number per scene, and hold it for about a second before the next one.
- Never record a finished demo as the user's video. Change the story, the words, the data and the scenes.
- Do not use real brand logos or pictures of real people unless the user supplies them.

Style notes may mention `readcheck.mjs`, `mix_master.py`, `synth_audio.py`, `npm` or built-in music names. Those tools are
not part of IDEConnect: use `video_inspect` frames to check, and `media_search` for music and sound effects.
