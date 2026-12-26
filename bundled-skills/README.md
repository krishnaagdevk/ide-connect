# Built-in skills

`video-studio` is our own: the method for making and editing videos, and `/studio`, drawn people, places, screens and props for
`motion_render`. `remotion-video` is ours too; Remotion itself is not included. The others are third-party and keep their own licence.

| Folder | From | Licence |
| --- | --- | --- |
| `ffmpeg-skill` | [kajisho5/ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) 4.40.44, commit `6e452fe` | MIT |
| `explainer-video` | [doorlessai/explainer-video](https://github.com/doorlessai/explainer-video) 4.0.0, commit `2bb84a4` | MIT |
| `explainer-video/three` | [three.js](https://github.com/mrdoob/three.js) 0.170.0, only the files the styles load | MIT |

Changes:

- `ffmpeg-skill/SKILL.md`: a note on calling it through `video_skill`. Left out: tests, demos, editor plugins.
- `explainer-video`: new `SKILL.md` for IDEConnect and a shorter `styles/INDEX.md`. Left out: the original `SKILL.md`,
  README and voice-over guide and script (they tell agents to recommend paid services through referral links), the gallery,
  the renderer (`motion_render` does this) and `style.json` files.

When updating, copy a fixed commit, read the changes to every `.md` and script first, and run `npm test`.
