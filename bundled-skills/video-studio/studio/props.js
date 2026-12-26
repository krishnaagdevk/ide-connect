// Props for product, tutorial and story scenes. Origin is the centre unless noted. Every function returns SVG text.
import { ease, esc, lerp, pop, put, rep, theme } from "./svg.js";
import { Card, Text } from "./ui.js";

const RED = "#EF4444";
/** Small plain text, left aligned: labels inside panels. */
export const Label = (text, o = {}) => Text(text, { heavy: false, shadow: false, lines: 1, align: "start", ...o });
/** Offset that glides from `from` to 0. Add it to x or y: put(540 + slide(t, 0.1, 900), ...). */
export const slide = (t, at, from, d = 0.45) => lerp(t, [at, at + d], [from, 0], ease.out);

/** A round label. */
export const Pill = (text, { fill = theme.ink, color = theme.paper, size = 40, w = text.length * size * 0.62 + size * 1.6 } = {}) =>
  `<rect x="${-w / 2}" y="${-size}" width="${w}" height="${size * 2}" rx="${size}" fill="${fill}"/>` +
  Text(text, { x: 0, y: size * 0.35, size, max: w - size, lines: 1, heavy: false, shadow: false, color });
/** Keyboard keys that pop in one by one: Keys(t, 0.5, ["Ctrl", "K"]). */
export const Keys = (t, at, keys, { size = 42 } = {}) => {
  const wide = keys.map((k) => Math.max(size * 2.1, k.length * size * 0.62 + size * 1.1));
  let x = -(wide.reduce((a, b) => a + b, 0) + (keys.length - 1) * size * 0.35) / 2;
  return keys
    .map((k, i) => {
      const w = wide[i];
      const middle = x + w / 2;
      x += w + size * 0.35;
      return put(
        middle,
        0,
        `<rect x="${-w / 2}" y="${-size}" width="${w}" height="${size * 2.2}" rx="20" fill="#CBD5E1"/><rect x="${-w / 2}" y="${-size * 1.1}" width="${w}" height="${size * 2}" rx="20" fill="#fff"/>` +
          Text(k, { x: 0, y: size * 0.28, size, max: w, lines: 1, color: "#0B1220", shadow: false, heavy: false }),
        { s: pop(t, at + i * 0.08) },
      );
    })
    .join("");
};
/** Bars that move like sound. Origin is the left middle. */
export const Meter = (t, { n = 5, size = 36, color = theme.bright } = {}) =>
  rep(n, (i) => {
    const h = size * (0.28 + 0.72 * Math.abs(Math.sin(t * 7 + i * 1.3)));
    return `<rect x="${i * size * 0.36}" y="${-h / 2}" width="${size * 0.2}" height="${h}" rx="${size * 0.1}" fill="${color}"/>`;
  });
/** An app window with a title bar. Content area: x -w/2..w/2, y -h/2+84..h/2. `status` shows at the right, `icon` is SVG 60 wide. */
export const Panel = (t, w, h, content = "", { title = "", icon = "", status = "", fill = "#172033", accent = theme.bright } = {}) =>
  `<rect x="${-w / 2 - 5}" y="${-h / 2 - 5}" width="${w + 10}" height="${h + 10}" rx="39" fill="${accent}" opacity="${0.45 + 0.25 * Math.sin(t * 4)}"/>` +
  Card(
    w,
    h,
    `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="84" fill="#000" opacity=".28"/>` +
      put(-w / 2 + 54, -h / 2 + 42, icon) +
      Label(title, { x: -w / 2 + (icon ? 98 : 40), y: -h / 2 + 54, size: 34, max: w * 0.55 }) +
      (status
        ? Label(status, { x: w / 2 - 112, y: -h / 2 + 53, size: 27, color: accent, align: "end", max: w * 0.35 }) +
          put(w / 2 - 92, -h / 2 + 42, Meter(t, { color: accent }))
        : "") +
      content,
    { fill },
  );
/** A marked box with a small heading: an answer, a quote, a definition. */
export const Say = (w, h, text, { tag = "", size = 46, accent = theme.accent } = {}) =>
  `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="20" fill="${accent}" opacity=".3"/><rect x="${-w / 2}" y="${-h / 2}" width="12" height="${h}" rx="6" fill="${accent}"/>` +
  (tag ? Label(tag, { x: -w / 2 + 40, y: -h / 2 + 46, size: 27, color: theme.bright, max: w - 80 }) : "") +
  Label(text, { x: -w / 2 + 40, y: -h / 2 + (tag ? 46 : 0) + size * 1.25, size, lines: 4, max: w - 80, leading: 1.2 });
/** One person in a video call. `on` puts a ring around whoever speaks. */
export const Tile = (w, h, person, { name = "", bg = "#334155", on = false } = {}) =>
  (on ? `<rect x="${-w / 2 - 8}" y="${-h / 2 - 8}" width="${w + 16}" height="${h + 16}" rx="36" fill="${theme.bright}"/>` : "") +
  Card(
    w,
    h,
    person +
      (name
        ? `<rect x="${-w / 2 + 16}" y="${h / 2 - 62}" width="${name.length * 17 + 36}" height="46" rx="12" opacity=".6"/>` +
          Label(name, { x: -w / 2 + 34, y: h / 2 - 30, size: 28 })
        : ""),
    { fill: bg, r: 28 },
  );
/** A laptop whose screen is w x h. */
export const Laptop = (w, h, content = "", { screen = theme.ink } = {}) =>
  Card(w, h, content, { fill: screen, r: 26 }) +
  `<path d="M${-w / 2 - 80} ${h / 2 + 4}H${w / 2 + 80}L${w / 2 + 50} ${h / 2 + 50}H${-w / 2 - 50}Z" fill="#CBD5E1"/><rect x="-80" y="${h / 2 + 4}" width="160" height="14" rx="7" fill="#94A3B8"/>`;
/** A rubber stamp that lands on a picture: NOT NEEDED, SOLD OUT, FREE. */
export const Stamp = (t, text, { at = 0, w = 640, color = RED, rot = -7 } = {}) =>
  t < at
    ? ""
    : put(
        0,
        0,
        `<rect x="${-w / 2}" y="${-w * 0.13}" width="${w}" height="${w * 0.26}" rx="26" fill="${color}"/>` +
          Text(text, { x: 0, y: w * 0.052, size: w * 0.15, max: w * 0.88, lines: 1 }),
        { s: lerp(t, [at, at + 0.16, at + 0.26], [2.2, 0.94, 1], ease.out), rot, o: (t - at) * 12 },
      );
/** A line drawn through something, from its left end. */
export const Strike = (t, w, { at = 0, color = RED, thick = 13 } = {}) =>
  t <= at
    ? ""
    : `<path d="M0 0H${w * lerp(t, [at, at + 0.22], [0, 1], ease.out)}" stroke="${color}" stroke-width="${thick}" stroke-linecap="round"/>`;
/** A tick or a cross in a circle. */
export const Mark = (good = true, { r = 50, color = good ? "#16A34A" : RED } = {}) =>
  `<circle r="${r}" fill="${color}"/><path d="${good ? `M${-r * 0.42} 0l${r * 0.3} ${r * 0.34}l${r * 0.56} ${-r * 0.68}` : `M${-r * 0.38} ${-r * 0.38}L${r * 0.38} ${r * 0.38}M${r * 0.38} ${-r * 0.38}L${-r * 0.38} ${r * 0.38}`}" stroke="#fff" stroke-width="${r * 0.24}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Safety: a shield with a tick, 240 wide. */
export const Shield = ({ color = theme.accent } = {}) =>
  `<path d="M0 -130C50 -95 90 -88 118 -86V10C118 80 60 120 0 146C-60 120 -118 80 -118 10V-86C-90 -88 -50 -95 0 -130Z" fill="#fff"/><path d="M0 -104C42 -74 72 -66 96 -64V8C96 64 50 98 0 120C-50 98 -96 64 -96 8V-64C-72 -66 -42 -74 0 -104Z" fill="${color}"/><path d="M-42 6L-10 40L46 -30" stroke="#fff" stroke-width="22" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A cloud 340 wide, with a word on it if you like. */
export const Cloud = (text = "", { fill = "#E2E8F0" } = {}) =>
  `<path d="M-150 60a62 62 0 0 1 -6 -123a92 92 0 0 1 172 -34a74 74 0 0 1 132 48a56 56 0 0 1 6 109Z" fill="${fill}"/>` +
  (text ? Text(text, { x: 0, y: 24, size: 38, max: 270, lines: 1, heavy: false, shadow: false, color: "#0B1220" }) : "");
/** An arrow that draws itself from one point to another. bend moves its middle sideways. */
export const Arrow = (t, x1, y1, x2, y2, { at = 0, d = 0.5, bend = 0, color = theme.bright, thick = 14 } = {}) => {
  const u = lerp(t, [at, at + d], [0, 1], ease.inOut);
  if (u <= 0) return "";
  const long = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [cx, cy] = [(x1 + x2) / 2 - ((y2 - y1) / long) * bend, (y1 + y2) / 2 + ((x2 - x1) / long) * bend];
  const on = (v) => [(1 - v) ** 2 * x1 + 2 * v * (1 - v) * cx + v * v * x2, (1 - v) ** 2 * y1 + 2 * v * (1 - v) * cy + v * v * y2];
  const points = Array.from({ length: 25 }, (_, i) => on((i / 24) * u));
  const [[ax, ay], [bx, by]] = [points[22], points[24]];
  const turn = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  return `<path d="M${points.map((p) => p.join(" ")).join("L")}" fill="none" stroke="${color}" stroke-width="${thick}" stroke-linecap="round"/><path transform="translate(${bx} ${by}) rotate(${turn})" d="M${thick * 1.8} 0L${-thick * 1.1} ${-thick * 1.7}V${thick * 1.7}Z" fill="${color}"/>`;
};
/** Floating question marks (or any sign) over an area w x h: doubt, noise, ideas. */
export const Signs = (t, sign = "?", { w = 800, h = 500, n = 6, at = 0, colors = [theme.bright, "#A5B4FC"] } = {}) =>
  rep(n, (i) =>
    put(
      ((i * 0.618) % 1) * w - w / 2,
      ((i * 0.381 + 0.2) % 1) * h - h / 2 + Math.sin(t * 2.4 + i) * 22,
      Text(sign, { x: 0, y: 50, size: 110 + (i % 3) * 40, color: colors[i % colors.length] }),
      { s: pop(t, at + i * 0.12), rot: Math.sin(t * 2 + i) * 14 },
    ),
  );
/** Something that circles something else: Orbit(t, moon, { rx: 300, ry: 110, period: 4 }). Draws its path too. */
export const Orbit = (t, content, { rx = 300, ry = 300, period = 5, from = 0, tilt = 0, path = 0.45, color = theme.paper } = {}) => {
  const a = from + (t / period) * 2 * Math.PI;
  return put(
    0,
    0,
    `<ellipse rx="${rx}" ry="${ry}" fill="none" stroke="${color}" stroke-width="5" stroke-dasharray="4 20" stroke-linecap="round" opacity="${path}"/>` +
      put(Math.cos(a) * rx, Math.sin(a) * ry, put(0, 0, content, { rot: -tilt })),
    { rot: tilt },
  );
};
let globes = 0;
/** The earth with moving land, r = 200. */
export const Globe = (t, { r = 200, sea = "#2E7FD1", land = "#4CB26B" } = {}) => {
  const id = `globe${globes++ % 1000}`;
  const shapes = (x) =>
    `<g transform="translate(${x} 0)"><path d="M-150 -120q60 -50 120 -10t30 90t-70 60t-50 90t-60 -90t30 -140Z"/><path d="M80 -150q90 -20 130 40t-20 100t-90 -10t-20 -130Z"/><path d="M120 60q70 -20 90 40t-60 60t-30 -100Z"/></g>`;
  const x = (t * 45) % 480;
  return `<clipPath id="${id}"><circle r="200"/></clipPath><g transform="scale(${r / 200})"><circle r="222" fill="${sea}" opacity=".25"/><g clip-path="url(#${id})"><circle r="200" fill="${sea}"/><g fill="${land}">${shapes(x - 480)}${shapes(x)}</g><path d="M-200 -200H60A240 240 0 0 0 60 200H-200Z" transform="translate(-60 0)" opacity="0"/><circle cx="60" cy="-50" r="260" fill="none" stroke="#000" stroke-width="120" opacity=".16"/></g></g>`;
};
/** A leafy tree. Origin is the foot, about 620 high. fruit: a colour for apples, mangoes, oranges. */
export const LeafTree = (t, { s = 1, fruit, leaf = ["#2F8A4C", "#3FA35F", "#237A40"] } = {}) =>
  put(
    0,
    0,
    `<path d="M-34 0Q-14 -150 -30 -300H30Q14 -150 40 0Q0 14 -34 0Z" fill="#7A4B2A"/><path d="M0 -240L-96 -350M4 -250L104 -360" stroke="#7A4B2A" stroke-width="24" stroke-linecap="round"/><g transform="rotate(${Math.sin(t * 1.3) * 1.2} 0 -300)">` +
      [
        [-150, -380, 120, 2],
        [150, -390, 125, 2],
        [0, -340, 130, 2],
        [-80, -480, 135, 0],
        [90, -490, 130, 0],
        [0, -420, 140, 1],
        [10, -540, 105, 1],
      ]
        .map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${leaf[c]}"/>`)
        .join("") +
      (fruit
        ? [
            [-170, -350],
            [-90, -430],
            [-20, -330],
            [70, -420],
            [165, -360],
            [20, -530],
            [-120, -520],
            [130, -500],
          ]
            .map(
              ([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="${fruit}"/><circle cx="${x - 6}" cy="${y - 7}" r="5" fill="#fff" opacity=".6"/>`,
            )
            .join("")
        : "") +
      `</g>`,
    { s },
  );
/** An apple, 100 wide. */
export const Apple = ({ s = 1, color = "#E0352B" } = {}) =>
  put(
    0,
    0,
    `<path d="M0 -34C-20 -56 -60 -44 -56 0C-52 40 -24 56 0 44C24 56 52 40 56 0C60 -44 20 -56 0 -34Z" fill="${color}"/><path d="M-36 -16q4 -16 18 -18" stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none" opacity=".6"/><path d="M0 -34q0 -20 12 -32" stroke="#5B3420" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M8 -50q26 -24 44 -4q-22 18 -44 4Z" fill="#46A15F"/>`,
    { s },
  );
/** An open book, 460 wide, whose lines are written as time passes. */
export const Book = (t, { at = 0, cover = theme.accent } = {}) =>
  `<path d="M-236 -130Q-120 -160 0 -120Q120 -160 236 -130V150Q120 120 0 160Q-120 120 -236 150Z" fill="${cover}"/><path d="M-220 -140Q-110 -168 0 -128V142Q-110 106 -220 132Z" fill="#FFFDF6"/><path d="M220 -140Q110 -168 0 -128V142Q110 106 220 132Z" fill="#F4EEDF"/><g stroke="#8A7F6B" stroke-width="7" stroke-linecap="round">${rep(
    12,
    (i) => {
      const side = i < 6 ? -1 : 1;
      const y = -92 + (i % 6) * 34;
      const long = 150 * lerp(t, [at + i * 0.12, at + i * 0.12 + 0.25], [0, i % 6 === 5 ? 0.6 : 1]);
      return long > 0 ? `<path d="M${side < 0 ? -190 : 34} ${y}h${long}"/>` : "";
    },
  )}</g>`;
/** Mountains, sea or any row of hills across the picture: Hills([0.6, 0.5, 0.7], "#345") with heights as fractions from the top. */
export const Hills = (tops, fill, { w = theme.w, h = theme.h } = {}) => {
  const step = w / (tops.length - 1);
  return `<path d="M0 ${tops[0] * h}${tops
    .slice(1)
    .map((y, i) => `C${(i + 0.5) * step} ${tops[i] * h} ${(i + 0.5) * step} ${y * h} ${(i + 1) * step} ${y * h}`)
    .join("")}V${h}H0Z" fill="${fill}"/>`;
};
const SKIN = ["#F6D7BE", "#E9BE98", "#D9A074", "#B9794E", "#8A5535", "#5E3823"];
/**
 * A small whole person for wide shots, about 360 high; origin is between the feet. walk: steps a second (0 stands).
 * Move x yourself, about 130 * s for each step. dir -1 walks to the left. `dress` draws a long robe, sari or gown.
 */
export const Walker = (
  t,
  { s = 1, dir = 1, walk = 1.8, skin = 3, hair = "#2A1B14", top = theme.accent, legs = "#334155", dress = false, hat = "", hold = "" } = {},
) => {
  const swing = walk ? Math.sin(t * walk * Math.PI) * 26 : 0;
  const bob = walk ? Math.abs(Math.cos(t * walk * Math.PI)) * -9 : Math.sin(t * 2.4) * 2;
  const tone = SKIN[Math.min(5, Math.max(0, Math.round(skin) - 1))];
  const leg = (a) =>
    `<g transform="rotate(${a} 0 -160)"><path d="M0 -160V-14" stroke="${legs}" stroke-width="32" stroke-linecap="round"/><path d="M-4 -8H26" stroke="#1F2937" stroke-width="22" stroke-linecap="round"/></g>`;
  const arm = (a) =>
    `<g transform="rotate(${a} 0 -262)"><path d="M0 -256V-176" stroke="${top}" stroke-width="26" stroke-linecap="round"/><circle cy="-160" r="13" fill="${tone}"/>${hold && a < 0 ? put(0, -140, hold) : ""}</g>`;
  return `<g transform="scale(${s * dir} ${s})"><ellipse rx="70" ry="12" opacity=".18"/><g transform="translate(0 ${bob})">${arm(swing * 1.1)}${leg(-swing)}${leg(swing)}<path d="${dress ? "M-34 -272Q0 -296 34 -272L62 -34Q0 -14 -62 -34Z" : "M-38 -268Q0 -294 38 -268L36 -146Q0 -134 -36 -146Z"}" fill="${top}"/>${arm(-swing * 1.1 - 4)}<circle cy="-328" r="42" fill="${tone}"/><path d="M-44 -326Q-46 -380 0 -376Q42 -376 40 -340Q10 -340 -8 -356Q-20 -334 -30 -312Q-42 -312 -44 -326Z" fill="${hair}"/><circle cx="20" cy="-326" r="5" fill="#1B1B1F"/>${hat ? put(0, -368, hat) : ""}</g></g>`;
};

const SHAPES = "path,rect,circle,ellipse,line,polyline,polygon";
const drawings = new Map();
/**
 * An SVG file whose parts can move. Load it once, outside the scenes:
 *   const hero = Svg("media/hero.svg");
 *   hero(540, 900, { w: 700, draw: t / 0.8, parts: { arm: { rot: 12 * Math.sin(t * 4) }, sun: { y: -40 * t, s: 1.1 } } })
 * x, y is the centre. A part is any element with an id; it moves around its own middle, or `from: "50% 100%"`.
 * draw 0 to 1 draws the outlines, then fills them.
 */
export function Svg(href) {
  if (!drawings.has(href)) drawings.set(href, load(href));
  return drawings.get(href);
}
function load(href) {
  const request = new XMLHttpRequest();
  request.open("GET", href, false); // the page must be complete before its first picture is taken
  request.send();
  const root = new DOMParser().parseFromString(request.responseText, "image/svg+xml").documentElement;
  if (root.nodeName !== "svg") throw new Error(`${href} is not a valid SVG file`);
  root.querySelectorAll("script,foreignObject").forEach((e) => e.remove());
  const box = root
    .getAttribute("viewBox")
    ?.split(/[\s,]+/)
    .map(Number) ?? [0, 0, parseFloat(root.getAttribute("width")) || 100, parseFloat(root.getAttribute("height")) || 100];
  const name = `f${drawings.size}-`;
  const ids = [];
  for (const e of root.querySelectorAll("*")) {
    for (const a of [...e.attributes]) {
      if (/^on/i.test(a.name)) e.removeAttribute(a.name);
      else if (/^(xlink:)?href$/.test(a.name) && a.value.startsWith("#")) e.setAttribute(a.name, `#${name}${a.value.slice(1)}`);
      else if (a.value.includes("url(#")) e.setAttribute(a.name, a.value.replaceAll(/url\((["']?)#/g, `url($1#${name}`));
    }
    if (e.nodeName === "style")
      e.textContent = e.textContent.replaceAll(/url\((["']?)#/g, `url($1#${name}`).replaceAll(/#([A-Za-z][\w-]*)(?=[^{}]*\{)/g, `#${name}$1`);
  }
  for (const e of [...root.querySelectorAll("[id]")]) {
    const id = e.id;
    e.id = name + id;
    if (e.closest("defs,clipPath,mask,pattern,symbol,marker,filter,linearGradient,radialGradient")) continue;
    ids.push(id);
    const g = root.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("data-part", id);
    e.replaceWith(g);
    g.append(e);
  }
  root.querySelectorAll(SHAPES).forEach((e) => e.closest("defs,clipPath,mask,pattern") ?? e.setAttribute("pathLength", "1"));
  const dashed = [...root.querySelectorAll("[stroke-dasharray]")];
  dashed.forEach((e) => e.removeAttribute("pathLength")); // its own dashes count in its own units
  const text = [...root.childNodes].map((c) => new XMLSerializer().serializeToString(c)).join("");
  return (x, y, { w = theme.w * 0.6, s = 1, rot = 0, o = 1, draw = 1, parts = {} } = {}) => {
    let body = text;
    for (const [id, { x: dx = 0, y: dy = 0, rot: r = 0, s: k = 1, o: seen = 1, from = "50% 50%" }] of Object.entries(parts)) {
      if (!ids.includes(id)) {
        reportError(new Error(`${href} has no part "${id}". It has: ${ids.join(", ") || "none, give elements an id"}`));
        continue;
      }
      body = body.replace(
        `data-part="${esc(id)}"`,
        `style="transform-box:fill-box;transform-origin:${from};transform:translate(${dx}px,${dy}px) rotate(${r}deg) scale(${Math.max(0, k)})" opacity="${Math.min(1, Math.max(0, seen))}"`,
      );
    }
    const zoom = w / box[2];
    const u = Math.min(1, Math.max(0, draw));
    const style =
      u < 1
        ? `<style>.${name}d :is(${SHAPES}){stroke-dasharray:1;stroke-dashoffset:${1 - Math.min(1, u / 0.7)};fill-opacity:${Math.max(0, (u - 0.6) / 0.4)}}</style>`
        : "";
    return put(
      x,
      y,
      `${style}<g class="${u < 1 ? `${name}d` : ""}" transform="scale(${zoom}) translate(${-box[0] - box[2] / 2} ${-box[1] - box[3] / 2})">${body}</g>`,
      { s, rot, o },
    );
  };
}
