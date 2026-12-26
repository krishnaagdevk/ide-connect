// import board from "./storyboard.js";
// import { play, Person, Text } from "/studio/index.js";
// play(board, { scenes: { hook: (t, s) => `...svg text...` } });
export * from "./svg.js";
export * from "./people.js";
export * from "./decor.js";
export * from "./ui.js";
export * from "./backdrop.js";
export * from "./props.js";
export * from "./scene.js";
import { Defs } from "./decor.js";
import { resetBackdrop } from "./backdrop.js";
import { Scene } from "./scene.js";
import { ease, theme } from "./svg.js";
import { EndCard, resetIds, Text } from "./ui.js";

const plain = (w) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/** Draws a scene from its "look" in storyboard.js. */
const fromLook = (t, s, { who = [], pill, ...look }, cast = {}) =>
  pill
    ? EndCard(t, { logo: Text(look.title ?? "", { x: 0, y: 0, size: Math.min(s.w, s.h) * 0.12, max: s.w * 0.84 }), line: look.small, pill })
    : Scene(t, s, { ...look, person: who.map((name) => ({ ...cast[name] })) });

/**
 * Draws the scene that is on at each moment. A scene function gets its own time t (0 at its start) and s:
 *   s.d length, s.T time in the video, s.w and s.h picture size, s.talk mouth opening for Person,
 *   s.at("word") when that word is spoken (scene time; pass a second argument for the 2nd, 3rd... time).
 * A scene without a function is drawn from its "look" in storyboard.js.
 * options.theme: { accent, bright, ink, paper, font } are the colours and font of the brand.
 * options.over(T, s) draws on top of every scene, options.kick: false turns off the small push at each cut.
 */
export function play(board, { scenes = {}, over, kick = true, theme: colours = {}, bg = "#101820" }) {
  const missing = board.scenes.filter((s) => !scenes[s.id] && !s.look).map((s) => s.id);
  if (missing.length) reportError(new Error(`No drawing for scenes: ${missing.join(", ")}`));
  const { w, h } = board;
  Object.assign(theme, { w, h }, board.theme, colours);
  document.documentElement.style.cssText = document.body.style.cssText = `margin:0;background:${bg};overflow:hidden`;
  const root = document.createElement("div");
  document.body.append(root);
  const draw = (T) => {
    const scene = board.scenes.findLast((s) => T >= s.start - 1e-4) ?? board.scenes[0];
    const t = Math.max(0, T - scene.start);
    const word = scene.words.find((x) => T >= x.s && T < x.e);
    const s = {
      ...{ T, w, h, d: scene.end - scene.start, id: scene.id, first: scene === board.scenes[0] },
      talk: word ? 0.3 + 0.7 * Math.abs(Math.sin((T - word.s) * 19 + 0.6)) : 0,
      at: (text, nth = 1) => {
        const hit = scene.words.filter((x) => plain(x.w).startsWith(plain(text)))[nth - 1];
        if (!hit) reportError(new Error(`Scene ${scene.id} never says "${text}"`));
        return hit ? hit.s - scene.start : 0;
      },
    };
    resetIds();
    resetBackdrop();
    const push = kick && !s.first && t < 0.25 ? 1.05 - 0.05 * ease.out(t / 0.25) : 1;
    const picture = scenes[scene.id]?.(t, s) ?? (scene.look ? fromLook(t, s, scene.look, board.cast) : "");
    root.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="display:block;width:100vw;height:100vh">${Defs()}<g transform="translate(${w / 2} ${h / 2}) scale(${push}) translate(${-w / 2} ${-h / 2})">${picture}</g>${over?.(T, s) ?? ""}</svg>`;
  };
  if (new URLSearchParams(location.search).has("capture")) {
    globalThis.STAGE = { seekTo: draw };
    draw(0);
  } else {
    const loop = () => (draw((performance.now() / 1000) % board.seconds), requestAnimationFrame(loop));
    loop();
  }
}
