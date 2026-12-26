// A finished-looking scene from a short description. Use it for simple scenes and draw the important ones yourself.
import { Backdrop } from "./backdrop.js";
import { Person } from "./people.js";
import { ease, lerp, pop, put, rnd, theme } from "./svg.js";
import { Emoji, Photo, Text, Title } from "./ui.js";

/**
 * Scene(t, s, { place, colors, person, arms, mood, title, small, art, emoji, picture, side, float })
 *   person: a description for Person, or a list of up to three. The first one speaks.
 *   art: your own SVG around 0,0, about 500 wide; or emoji: "🍎"; or picture: "media/x.png" (also .svg).
 *   side: "left" or "right" is where the person stands; it alternates by itself. mood -1 to 1.
 * It works in 9:16, 1:1 and 16:9, and leaves room for captions.
 */
export function Scene(
  t,
  s,
  { place = "gradient", colors, person, arms, mood = 0.8, title = "", small = "", art = "", emoji = "", picture = "", side, titleAt = 0.05 } = {},
) {
  const { w, h } = theme;
  const tall = h >= w;
  const seed = [...s.id].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const people = [person ?? []].flat().slice(0, 3);
  const left = (side ?? (seed % 2 ? "left" : "right")) === "left";
  const mirror = (x) => (left ? x : w - x);
  // A slow camera: closer or to the side, never still
  const u = ease.inOut(Math.min(1, t / Math.max(1, s.d)));
  const camera = 1.02 + 0.07 * (seed % 3 ? u : 1 - u);
  const drift = (rnd(seed) - 0.5) * 50 * u;
  const far = put(w / 2 + drift, h / 2, put(-w / 2, -h / 2, Backdrop(place, { t, colors })), { s: camera + 0.04 });

  const thing =
    art || (emoji ? Emoji(emoji, { size: 420 }) : "") || (picture ? Photo(t, picture, { x: -270, y: -270, w: 540, h: 540, r: 40, d: s.d }) : "");
  const alone = people.length === 0;
  const scale = (tall ? 1.35 : h / 900) * (people.length > 1 ? 0.78 : 1);
  const spots = tall
    ? [[mirror(thing ? 330 : w / 2)], [w * 0.29, w * 0.72], [w * 0.2, w * 0.5, w * 0.8]][Math.max(0, people.length - 1)]
    : [[mirror(w * 0.24)], [mirror(w * 0.17), mirror(w * 0.38)], [mirror(w * 0.13), mirror(w * 0.31), mirror(w * 0.49)]][
        Math.max(0, people.length - 1)
      ];
  const cast = people
    .map((who, i) =>
      Person({
        ...{ smile: mood, brow: mood < 0 ? 1 : 0, gx: (left ? 1 : -1) * (thing ? 5 : 0), gy: thing ? -3 : 0 },
        ...{ arms: arms ?? (thing && i === 0 && t > s.d * 0.35 ? [left ? "point" : "point-left"] : []), id: `s${i}` },
        ...who,
        x: spots[i] + (left ? -1 : 1) * lerp(t, [0, 0.4], [tall ? 260 : 420, 0], ease.out),
        y: (tall ? h * (h > w * 1.3 ? 0.5 : 0.55) : h * 0.47) + (i % 2) * 26,
        s: scale,
        t: t + i * 0.7,
        talk: i === 0 ? s.talk : 0,
      }),
    )
    .join("");
  const [ax, ay, as] = alone
    ? [tall ? w / 2 : title ? w * 0.72 : w / 2, h * 0.47, tall ? 1.5 : 1.2]
    : tall
      ? [people.length > 1 ? w / 2 : mirror(w * 0.77), h * (people.length > 1 ? 0.33 : 0.4), 0.72]
      : [mirror(w * 0.72), h * (title ? 0.56 : 0.45), 1];
  const object = thing ? put(ax, ay + Math.sin(t * 2.1) * 16, thing, { s: as * pop(t, 0.18, 0.4), rot: Math.sin(t * 1.6) * 4 }) : "";
  const words = title
    ? tall
      ? Title(t, title, { small, at: titleAt })
      : put(
          alone && !thing ? w / 2 : mirror(w * (alone ? 0.28 : 0.71)),
          h * 0.22,
          (small ? Text(small, { x: 0, y: -100, size: 44, max: w * 0.44, lines: 1 }) : "") +
            Text(title, { x: 0, y: 0, size: 104, max: w * (alone && !thing ? 0.8 : 0.46), lines: 2, color: theme.bright }),
          { s: pop(t, titleAt) },
        )
    : "";
  return (
    far +
    put(w / 2, h / 2, put(-w / 2, -h / 2, (tall && people.length === 1 ? "" : object) + cast + (tall && people.length === 1 ? object : "")), {
      s: camera,
    }) +
    words
  );
}
