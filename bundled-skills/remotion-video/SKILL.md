---
name: remotion-video
description: Make videos in React with Remotion - titles, captions, charts, product demos, data-driven or repeated videos. Use when the user asks for Remotion, wants a template rendered many times with other data, or the project already uses Remotion.
---

# remotion-video

Pick the right tool first. Cutting footage: `project.video.json` and `video_render`. One drawn or animated scene:
`motion_render`. Remotion: React components, one template with many data sets, or an existing Remotion project.

## Set up (once per project)

1. Tell the user: Remotion is free for individuals and companies of up to 3 people; bigger companies need a licence
   (remotion.dev/license). It adds about 250 MB to `node_modules`.
2. `run_command` in the video folder, all Remotion packages at the same version:
   `npm install --save-exact remotion @remotion/cli @remotion/transitions @remotion/captions react react-dom`
   (run `npm init -y` first if there is no `package.json`).
3. `create_file` `src/index.tsx`:

```tsx
import React from "react";
import { AbsoluteFill, Composition, interpolate, OffthreadVideo, registerRoot, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

const Title: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = spring({ frame, fps, config: { damping: 14 } });
  const opacity = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <h1 style={{ font: "900 120px Arial", color: "#fff", scale: String(scale), opacity }}>{text}</h1>
    </AbsoluteFill>
  );
};

const Promo: React.FC<{ title: string }> = ({ title }) => (
  <AbsoluteFill style={{ background: "#14213D" }}>
    <OffthreadVideo src={staticFile("take1.mp4")} muted />
    <Sequence from={15} durationInFrames={60}><Title text={title} /></Sequence>
  </AbsoluteFill>
);

registerRoot(() => (
  <Composition id="Promo" component={Promo} width={1080} height={1920} fps={30} durationInFrames={150} defaultProps={{ title: "Hello" }} />
));
```

## Work

1. `remotion_render` `list`: ids, sizes, lengths.
2. `remotion_render` `frames`, one frame in the middle of each scene. Look, fix, look again. Seconds, not minutes.
3. `remotion_render` `render`. The clip lands in `media/`: use it in `project.video.json` for captions, music and
   loudness, or as an overlay with `transparent: true` and `"width": 1`. Then `video_inspect` qc.
4. The same video with other data: call `render` again with other `props` and another `name`.

## Rules

- Every movement comes from `useCurrentFrame()`. CSS transitions, `@keyframes`, timers and `Math.random()` flicker in
  a render; use `interpolate`, `spring` and `random("seed")`.
- Times are frames: seconds times `fps`. Clamp `interpolate` with `extrapolateLeft` and `extrapolateRight`.
- Files: `staticFile("name.mp4")` reads from `public/`, or from `media/` when the project has no `public/` folder. Use
  `<OffthreadVideo>`, `<Img>` and `<Audio>`, never plain `<video>`, `<img>` or `<audio>`.
- Scenes: `<Sequence from durationInFrames>`, or `<Series>` one after another. Inside, `useCurrentFrame()` starts at 0.
- Transitions: `TransitionSeries` from `@remotion/transitions`; each one shortens the video by its own length.
- Length from data: `calculateMetadata` on the `Composition`.
- Captions: `words/<file>.json` holds `{w, s, e}` in seconds; highlight the word where `s <= frame / fps < e`.
- Vertical video: titles between 10 % and 24 % of the height, captions near 70 %, nothing under 80 %.
