// Small helpers: SVG text from h(), and motion that depends only on the time.
const KEEP =
  /^(viewBox|preserveAspectRatio|gradientUnits|gradientTransform|patternUnits|patternTransform|stdDeviation|textLength|lengthAdjust|clipPathUnits|maskUnits|refX|refY|markerWidth|markerHeight)$/;
const flat = (c) => (Array.isArray(c) ? c.map(flat).join("") : c === null || c === undefined || c === false || c === true ? "" : String(c));

export const Fragment = ({ children }) => flat(children);

/** h("circle", { r: 5, strokeWidth: 2 }, ...children) as SVG text. A function as tag is called with its properties. */
export function h(tag, props, ...children) {
  if (typeof tag === "function") return flat(tag({ ...props, children }));
  let out = `<${tag}`;
  for (const [key, value] of Object.entries(props ?? {})) {
    if (key === "key" || value === undefined || value === null || value === false) continue;
    out += ` ${KEEP.test(key) ? key : key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}="${String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`;
  }
  return `${out}>${flat(children)}</${tag}>`;
}

/** Colours and size every helper starts from. play(board, { theme }) sets them. */
export const theme = {
  accent: "#5146E5",
  bright: "#FFD34D",
  ink: "#0B0D17",
  paper: "#F7F5F2",
  font: "'Arial Black', 'Archivo Black', Impact, 'Nirmala UI', sans-serif",
  w: 1080,
  h: 1920,
};

/** Text from data, safe inside SVG. */
export const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** The same "random" number for the same i, 0 to 1. Never use Math.random(). */
export const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** f(0) ... f(n - 1), joined. */
export const rep = (n, f) => flat(Array.from({ length: n }, (_, i) => f(i)));

export const ease = {
  linear: (u) => u,
  in: (u) => u ** 3,
  out: (u) => 1 - (1 - u) ** 3,
  inOut: (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2),
};
/** lerp(t, [0, 1, 2], [0, 100, 50]): the value at t, held before the first and after the last time. */
export function lerp(t, times, values, curve = ease.linear) {
  if (t <= times[0]) return values[0];
  for (let i = 1; i < times.length; i++) {
    if (t <= times[i]) return values[i - 1] + (values[i] - values[i - 1]) * curve((t - times[i - 1]) / (times[i] - times[i - 1]));
  }
  return values[times.length - 1];
}
/** 0 before `at`, then springs to 1 with a small overshoot. Use it for everything that appears. */
export const pop = (t, at = 0, bounce = 0.35) => {
  const u = t - at;
  if (u <= 0) return 0;
  const damping = 17 - 12 * bounce;
  return 1 - Math.exp(-damping * u) * (Math.cos(17 * u) + (damping / 17) * Math.sin(17 * u));
};

/** Moves, turns and scales SVG text around its own origin. */
export const put = (x, y, content, { s = 1, rot = 0, o = 1 } = {}) =>
  s <= 0 || o <= 0 ? "" : `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" opacity="${Math.min(1, o)}">${flat(content)}</g>`;
