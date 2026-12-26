// Titles and product mock-ups. Origin is the centre unless noted. Every function returns SVG text.
import { ease, esc, lerp, pop, put, rep, theme } from "./svg.js";

const ruler = document.createElement("canvas").getContext("2d");
const widthOf = (text, size, font, weight) => {
  ruler.font = `${weight} ${size}px ${font}`;
  return ruler.measureText(text).width;
};

/** Wrapped text that always fits: Text("Two lines", { x, y, size, max, color, lines, align, heavy, shadow }). y is the first baseline. */
export function Text(
  text,
  {
    x = theme.w / 2,
    y = 300,
    size = 80,
    max = theme.w * 0.84,
    color = theme.paper,
    lines = 3,
    align = "middle",
    heavy = true,
    shadow = true,
    leading = 1.12,
  } = {},
) {
  const font = heavy ? theme.font : "Arial, sans-serif";
  const weight = heavy ? 400 : 700;
  const wrap = (s) => {
    const out = [];
    for (const part of String(text).split("\n")) {
      let line = "";
      for (const word of part.split(" ")) {
        if (line && widthOf(`${line} ${word}`, s, font, weight) > max) {
          out.push(line);
          line = word;
        } else line = line ? `${line} ${word}` : word;
      }
      out.push(line);
    }
    return out;
  };
  let rows = wrap(size);
  while (size > 16 && (rows.length > lines || rows.some((r) => widthOf(r, size, font, weight) > max))) {
    size *= 0.94;
    rows = wrap(size);
  }
  return `<g font-family="${font}" font-weight="${weight}" font-size="${size}" text-anchor="${align}" fill="${color}"${heavy && shadow ? ` stroke="${theme.ink}" stroke-width="${size * 0.13}" stroke-linejoin="round" paint-order="stroke"` : ""}${shadow ? ' style="filter:drop-shadow(0 6px 14px rgba(0,0,0,.55))"' : ""}>${rows.map((r, i) => `<text x="${x}" y="${y + i * size * leading}">${esc(r)}</text>`).join("")}</g>`;
}

/** A big title at the top that pops in at `at`: small line above, big word below. */
export const Title = (
  t,
  big,
  {
    small = "",
    at = 0.05,
    y = theme.h * (theme.h > theme.w ? 0.193 : 0.24),
    w = theme.w,
    color = theme.bright,
    size = Math.min(theme.w, theme.h) * 0.139,
  } = {},
) =>
  put(
    w / 2,
    y,
    (small ? Text(small, { x: 0, y: -size * 0.95, size: size * 0.36, max: w * 0.84, lines: 1 }) : "") +
      Text(big, { x: 0, y: 0, size, max: w * 0.86, lines: 2, color }),
    { s: pop(t, at) },
  );

let nextId = 0;
const card = (w, h, r, fill, content) => {
  const id = `card${nextId++}`;
  return `<rect x="${-w / 2 + 6}" y="${-h / 2 + 18}" width="${w}" height="${h}" rx="${r}" opacity=".35"/><clipPath id="${id}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${r}"/></clipPath><g clip-path="url(#${id})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${fill}"/>${content}</g>`;
};
/** A rounded panel. Draw `content` around 0,0; it is cut off at the edge. */
export const Card = (w, h, content = "", { fill = "#fff", r = 34 } = {}) => card(w, h, r, fill, content);
/** A browser window. Content area: x -w/2..w/2, y -h/2+64..h/2. */
export const Browser = (w, h, content = "", { url = "example.com" } = {}) =>
  card(
    w,
    h,
    28,
    "#fff",
    content +
      `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="64" fill="#E7ECE9"/>${["#FF5F57", "#FEBC2E", "#28C840"].map((c, i) => `<circle cx="${-w / 2 + 34 + i * 30}" cy="${-h / 2 + 32}" r="9" fill="${c}"/>`).join("")}<rect x="${-w / 2 + 130}" y="${-h / 2 + 13}" width="${w - 170}" height="38" rx="19" fill="#fff"/><text x="${-w / 2 + 152}" y="${-h / 2 + 41}" font-family="Arial" font-size="24" fill="#55635C">${esc(url)}</text>`,
  );
/** A phone 380 x 780. Screen: x -174..174, y -374..374. */
export const Phone = (content = "", { screen = "#DCEBE3" } = {}) =>
  `<rect x="-184" y="-372" width="380" height="780" rx="58" opacity=".35"/><rect x="-190" y="-390" width="380" height="780" rx="58" fill="#0D1411"/>${card(348, 748, 44, screen, content)}<rect x="-54" y="-366" width="108" height="26" rx="13" fill="#0D1411"/>`;
/** A chat bubble. side -1 is received (left), 1 is sent (right). Origin is its top corner on that side. */
export function Bubble(text, { side = -1, max = 240, size = 28, fill, color } = {}) {
  const rows = [""];
  for (const word of String(text).split(" ")) {
    const line = `${rows.at(-1)} ${word}`.trim();
    if (rows.at(-1) && widthOf(line, size, "Arial", 700) > max) rows.push(word);
    else rows[rows.length - 1] = line;
  }
  const w = Math.max(...rows.map((r) => widthOf(r, size, "Arial", 700))) + size * 1.6;
  const x = side < 0 ? 0 : -w;
  return `<rect x="${x}" width="${w}" height="${rows.length * size * 1.25 + size}" rx="${size * 0.8}" fill="${fill ?? (side < 0 ? "#fff" : "#D8F8E4")}"/>${rows.map((r, i) => `<text x="${x + size * 0.8}" y="${size * 1.45 + i * size * 1.25}" font-family="Arial" font-weight="700" font-size="${size}" fill="${color ?? "#15221B"}">${esc(r)}</text>`).join("")}`;
}
/** A notification with a tick that pops in at `at`. */
export const Toast = (t, text, { at = 0, x = theme.w / 2, y = theme.h * 0.6, w = 520, accent = theme.accent } = {}) =>
  put(
    x,
    y,
    `<rect x="${-w / 2}" y="-40" width="${w}" height="80" rx="40" fill="${theme.ink}" stroke="${accent}" stroke-width="4"/><circle cx="${-w / 2 + 42}" r="23" fill="${accent}"/><path d="M${-w / 2 + 31} 0l8 9l15-17" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>` +
      Text(text, { x: -w / 2 + 78, y: 11, size: 30, max: w - 110, lines: 1, align: "start", heavy: false, shadow: false }),
    { s: pop(t, at) },
  );
/** Bars that grow one after another. values: [["Mon", 12], ...]. Origin is the bottom left. Label invented numbers as examples. */
export const Bars = (t, values, { w = 700, h = 360, at = 0, color = theme.accent, ink = "#15221B" } = {}) => {
  const top = Math.max(...values.map((v) => v[1]));
  const step = w / values.length;
  return rep(values.length, (i) => {
    const high = Math.max(0, (values[i][1] / top) * h * pop(t, at + i * 0.09, 0.1));
    return `<rect x="${i * step + step * 0.15}" y="${-high}" width="${step * 0.7}" height="${high}" rx="10" fill="${color}"/><text x="${(i + 0.5) * step}" y="38" text-anchor="middle" font-family="Arial" font-weight="700" font-size="26" fill="${ink}">${esc(values[i][0])}</text>`;
  });
};
/** A logo file in one colour, e.g. Logo("media/logo.svg", { x: 390, y: 90, w: 300, h: 56, color: "#fff" }). x, y is its top left. Without color it keeps its own. */
export const Logo = (href, { x = 0, y = 0, w = 300, h = 60, color } = {}) => {
  const image = (style) => `<image href="${esc(href)}" x="${x}" y="${y}" width="${w}" height="${h}"${style}/>`;
  if (!color) return image("");
  const id = `logo${nextId++}`;
  return `<mask id="${id}">${image(' style="filter:brightness(0) invert(1)"')}</mask><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" mask="url(#${id})"/>`;
};
/** Ends an idea: a dark full-screen card with a logo or name, a line and a button-like pill. */
export const EndCard = (t, { w = theme.w, h = theme.h, logo = "", line = "", pill = "", bg = theme.ink, accent = theme.bright } = {}) =>
  `<rect width="${w}" height="${h}" fill="${bg}"/>` +
  put(w / 2, h * 0.4, logo, { s: 0.8 + 0.2 * pop(t, 0.05) + t * 0.012, o: t * 6 }) +
  put(w / 2, h * 0.54, Text(line, { x: 0, y: 0, size: Math.min(w, h) * 0.074, max: w * 0.84, lines: 3 }), {
    s: 0.9 + 0.1 * pop(t, 0.25),
    o: (t - 0.2) * 6,
  }) +
  (pill
    ? put(
        w / 2,
        h * 0.7,
        `<rect x="${-Math.min(w, h) * 0.38}" y="-46" width="${Math.min(w, h) * 0.76}" height="92" rx="46" fill="none" stroke="${accent}" stroke-width="4"/>` +
          Text(pill, { x: 0, y: 12, size: 34, max: Math.min(w, h) * 0.68, lines: 1, color: accent, shadow: false }),
        { s: pop(t, 0.45) * (1 + 0.02 * Math.sin(t * 6)) },
      )
    : "");
/** Words that jump in one after another. Give times with s.at() to follow the voice, or a gap in seconds. */
export const Words = (
  t,
  text,
  {
    x = theme.w / 2,
    y = theme.h * 0.4,
    size = Math.min(theme.w, theme.h) * 0.13,
    max = theme.w * 0.86,
    at = 0,
    gap = 0.16,
    times,
    color = theme.paper,
    hot = [],
    hotColor = theme.bright,
  } = {},
) => {
  const rows = [[]];
  const space = size * 0.32;
  let used = 0;
  String(text)
    .split(/\s+/)
    .forEach((word, i) => {
      const wide = widthOf(word, size, theme.font, 400);
      if (rows.at(-1).length && used + wide > max) (rows.push([]), (used = 0));
      rows.at(-1).push({ word, i, wide });
      used += wide + space;
    });
  return rows
    .map((row, r) => {
      let left = x - (row.reduce((sum, c) => sum + c.wide, 0) + space * (row.length - 1)) / 2;
      return row
        .map(({ word, i, wide }) => {
          const middle = left + wide / 2;
          left += wide + space;
          return put(middle, y + r * size * 1.16, Text(word, { x: 0, y: 0, size, max: 1e5, color: hot.includes(i) ? hotColor : color }), {
            s: pop(t, times?.[i] ?? at + i * gap),
          });
        })
        .join("");
    })
    .join("");
};
/** A number that counts up: Counter(t, 0, 95, { after: "%" }). Only real numbers. */
export const Counter = (t, from, to, { at = 0, d = 1.2, digits = 0, before = "", after = "", ...text } = {}) =>
  Text(
    before +
      lerp(t, [at, at + d], [from, to], ease.out).toLocaleString("en-US", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }) +
      after,
    { size: Math.min(theme.w, theme.h) * 0.22, color: theme.bright, lines: 1, ...text },
  );
/** Points that slide in, with numbers or ticks. x, y is the left edge of the first. */
export const List = (
  t,
  items,
  { x = theme.w * 0.1, y = theme.h * 0.32, size = 58, max = theme.w * 0.7, at = 0, gap = 0.5, times, numbers = false } = {},
) =>
  items
    .map((item, i) => {
      const p = pop(t, times?.[i] ?? at + i * gap, 0.2);
      const r = size * 0.62;
      const mark = numbers
        ? Text(String(i + 1), { x: 0, y: size * 0.27, size: size * 0.72, max: r * 2, shadow: false })
        : `<path d="M${-r * 0.42} 0l${r * 0.3} ${r * 0.34}l${r * 0.56} ${-r * 0.68}" stroke="${theme.paper}" stroke-width="${r * 0.22}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      return put(
        x + r - (1 - p) * 120,
        y + i * size * 2.1,
        `<circle r="${r}" fill="${theme.accent}"/>${mark}` +
          Text(item, { x: r + size * 0.5, y: size * 0.34, size, max, lines: 1, align: "start" }),
        { o: p * 1.5 },
      );
    })
    .join("");
/** A line chart that draws itself. values: numbers. Origin is the bottom left. */
export const Line = (t, values, { w = 800, h = 400, at = 0, d = 1.2, color = theme.bright } = {}) => {
  const low = Math.min(...values, 0);
  const span = Math.max(...values) - low || 1;
  const points = values.map((v, i) => [(i / (values.length - 1)) * w, -((v - low) / span) * h]);
  const u = lerp(t, [at, at + d], [0, 1], ease.inOut);
  const [ex, ey] = [
    u * w,
    lerp(
      u * w,
      points.map((p) => p[0]),
      points.map((p) => p[1]),
    ),
  ];
  const drawn = [...points.filter((p) => p[0] < ex), [ex, ey]];
  return `<path d="M0 0H${w}M0 ${-h / 2}H${w}M0 ${-h}H${w}" stroke="${theme.paper}" stroke-width="3" opacity=".18"/><path d="M0 0L${drawn.join("L")}L${ex} 0Z" fill="${color}" opacity=".18"/><path d="M${drawn.join("L")}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${ex}" cy="${ey}" r="18" fill="${color}"/>`;
};
const TOKENS =
  /(\/\/.*|#(?![0-9a-fA-F]{6}\b).*|"[^"\n]*"?|'[^'\n]*'?|`[^`]*`?)|\b(const|let|var|function|return|import|from|export|if|else|for|while|await|async|def|class|new|in|of|print|SELECT|FROM|WHERE|true|false|None|null)\b|\b(\d+(?:\.\d+)?)\b/g;
/** An editor or terminal in which text is typed. speed is characters a second. Origin is the centre. */
export const Code = (t, source, { w = theme.w * 0.88, h = 640, at = 0, speed = 38, size = 40, title = "", bg = "#12141F" } = {}) => {
  const all = String(source).split("\n");
  size = Math.min(size, (w - 100) / (Math.max(...all.map((r) => r.length)) * 0.56), (h - 130) / (all.length * 1.5));
  let left = Math.max(0, Math.floor((t - at) * speed));
  const typing = left < source.length;
  let caret = "";
  const rows = all.map((row, i) => {
    if (left < 0) return "";
    const shown = row.slice(0, left);
    const y = -h / 2 + 100 + (i + 0.8) * size * 1.5;
    if (left <= row.length || i === all.length - 1)
      caret = `<rect x="${-w / 2 + 50 + shown.length * size * 0.55}" y="${y - size * 0.85}" width="${size * 0.5}" height="${size * 1.1}" fill="${theme.bright}" opacity="${typing || t % 1 < 0.5 ? 0.9 : 0}"/>`;
    left -= row.length + 1;
    let from = 0;
    let out = "";
    for (const m of shown.matchAll(TOKENS)) {
      const comment = /^(\/\/|#)/.test(m[0]);
      out +=
        esc(shown.slice(from, m.index)) +
        `<tspan fill="${m[1] ? (comment ? "#7C86A8" : "#9BE49B") : m[2] ? "#FF8FB1" : "#FFC777"}">${esc(m[0])}</tspan>`;
      from = m.index + m[0].length;
    }
    return `<text xml:space="preserve" x="${-w / 2 + 50}" y="${y}" textLength="${shown.length * size * 0.55}" lengthAdjust="spacingAndGlyphs">${out + esc(shown.slice(from))}</text>`;
  });
  const dots = ["#FF5F57", "#FEBC2E", "#28C840"]
    .map((c, i) => `<circle cx="${-w / 2 + 44 + i * 36}" cy="${-h / 2 + 40}" r="11" fill="${c}"/>`)
    .join("");
  return card(
    w,
    h,
    30,
    bg,
    `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="80" fill="#fff" opacity=".07"/>${dots}<text x="0" y="${-h / 2 + 51}" text-anchor="middle" font-family="Arial" font-size="28" fill="#A9B1CC">${esc(title)}</text><g font-family="Consolas, 'Cascadia Mono', Menlo, monospace" font-size="${size}" fill="#E6E9F5">${rows.join("")}</g>${caret}`,
  );
};
/** Any object as a colour picture: Emoji("🚀", { size: 300 }). Origin is the centre. */
export const Emoji = (symbol, { x = 0, y = 0, size = 200 } = {}) =>
  `<text x="${x}" y="${y + size * 0.35}" font-size="${size}" text-anchor="middle" font-family="'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif">${esc(symbol)}</text>`;
/** A picture file that slowly moves closer. Without size it fills the frame. */
export const Photo = (t, href, { x = 0, y = 0, w = theme.w, h = theme.h, d = 4, zoom = 1.12, r = 0, shade = 0 } = {}) => {
  const id = `photo${nextId++}`;
  const s = lerp(t, [0, d], [1, zoom]);
  return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath><g clip-path="url(#${id})"><image href="${esc(href)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" transform="translate(${x + w / 2} ${y + h / 2}) scale(${s}) translate(${-x - w / 2} ${-y - h / 2})"/><rect x="${x}" y="${y}" width="${w}" height="${h}" opacity="${shade}"/></g>`;
};
/** Call at the start of every frame: keeps ids the same. play does it. */
export const resetIds = () => (nextId = 0);
