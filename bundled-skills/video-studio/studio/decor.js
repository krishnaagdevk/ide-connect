// Drawn decoration and props for a 1080x1920 picture. Every function returns SVG text and needs Defs() once (play adds it).
import { Fragment, h as el, lerp, rep, rnd } from "./svg.js";
import { Flower, SantaHat } from "./people.js";
const GREEN = "#12965A",
  LIME = "#3DE08A",
  PAPER = "#F7F5F2",
  INK = "#06100B",
  GOLD = "#E9B949",
  RED = "#D3222F";
export const Glow = ({ x, y, r, c = "warm", o = 1 }) => el("circle", { cx: x, cy: y, r, fill: `url(#glow-${c})`, opacity: o });
export const Lights = ({ y, t, sag = 70, n = 13, seed = 0 }) => {
  const at = (k) => y + sag * Math.sin(((k * 2) % 1) * Math.PI);
  return el(
    "g",
    null,
    el("path", {
      d: `M-10 ${y}Q270 ${y + sag * 2} 540 ${y}Q810 ${y + sag * 2} 1090 ${y}`,
      fill: "none",
      stroke: "#0A1511",
      strokeWidth: 5,
    }),
    rep(n, (i) => {
      const k = (i + 0.5) / n,
        x = k * 1080,
        by = at(k) + 14,
        on = 0.55 + 0.45 * Math.sin(t * 5 + i * 1.9 + seed),
        c = ["#FFD36B", "#FF7A6B", "#6BF0A8"][i % 3];
      return el(
        "g",
        null,
        el("circle", { cx: x, cy: by, r: 30, fill: c, opacity: 0.2 * on }),
        el("ellipse", { cx: x, cy: by, rx: 10, ry: 14, fill: c, opacity: 0.45 + 0.55 * on }),
      );
    }),
  );
};
export const Star = ({ x, y, r, c, c2, t, cord = 200 }) =>
  el(
    "g",
    { transform: `translate(${x} ${y - cord}) rotate(${Math.sin(t * 1.7 + x) * 2.5}) translate(0 ${cord})` },
    el("path", { d: `M0 ${-cord}V${-r}`, stroke: "#0A1511", strokeWidth: 4 }),
    el("circle", { r: r * 1.9, fill: "url(#glow-warm)", opacity: 0.55 + 0.1 * Math.sin(t * 3 + x) }),
    rep(5, (i) =>
      el(
        "g",
        { transform: `rotate(${i * 72})` },
        el("path", { d: `M0 ${-r}L${r * 0.235} ${-r * 0.32}L0 0Z`, fill: c2 }),
        el("path", { d: `M0 ${-r}L${-r * 0.235} ${-r * 0.32}L0 0Z`, fill: c }),
        el("circle", { cy: -r * 0.45, r: r * 0.045, fill: "#FFF3C9" }),
      ),
    ),
    el("path", {
      d: `M0 ${r * 0.85}V${r * 1.25}M-6 ${r * 1.2}V${r * 1.5}M0 ${r * 1.2}V${r * 1.55}M6 ${r * 1.2}V${r * 1.5}`,
      stroke: c2,
      strokeWidth: 4,
    }),
  );
export const Toran = ({ y, t, x0 = 0, w = 1080, n = 5 }) =>
  el(
    "g",
    null,
    rep(n, (k) => {
      const W = w / n,
        sx = x0 + k * W;
      return el(
        "g",
        null,
        rep(9, (i) => {
          const u = i / 9;
          return el(Flower, {
            x: sx + u * W,
            y: y + Math.sin(u * Math.PI) * 46 + Math.sin(t * 2 + k + i) * 1.5,
            r: 17,
            c: i % 2 ? "#F28C13" : "#F7B21E",
            c2: i % 2 ? "#FFB02E" : "#FFDC5E",
          });
        }),
        el("path", { d: `M${sx} ${y + 6}q-20 34 0 74q20 -40 0 -74Z`, fill: "#1E8C4E" }),
        el("path", { d: `M${sx} ${y + 10}v56`, stroke: "#0F5F33", strokeWidth: 3 }),
      );
    }),
  );
export const Sparkles = ({ t, n = 26, seed = 0, o = 1 }) =>
  el(
    "g",
    { opacity: o },
    rep(n, (i) => {
      const s = i + seed * 50,
        x = rnd(s) * 1080 + Math.sin(t + i) * 20,
        y = 1920 - ((rnd(s + 9) * 1920 + t * (60 + rnd(s + 3) * 90)) % 1920),
        r = 3 + rnd(s + 5) * 7,
        a = 0.3 + 0.7 * Math.abs(Math.sin(t * 3 + i * 2));
      return i % 3
        ? el("circle", { cx: x, cy: y, r: r * 0.6, fill: "#FFE7A6", opacity: a * 0.8 })
        : el("path", {
            transform: `translate(${x} ${y}) scale(${r / 7})`,
            d: "M0 -16Q2 -2 16 0Q2 2 0 16Q-2 2 -16 0Q-2 -2 0 -16Z",
            fill: "#FFF3CC",
            opacity: a,
          });
    }),
  );
export const Rays = ({ x, y, t, o, len = 1700, up }) =>
  el(
    "g",
    { transform: `translate(${x} ${y})`, opacity: o },
    rep(up ? 9 : 16, (i) => {
      const a = up ? -90 + (i - 4) * 15 + Math.sin(t * 1.5 + i) * 3 : i * 22.5 + t * 14;
      return el("path", {
        transform: `rotate(${a})`,
        d: `M0 -14L${len} ${-len * 0.055}V${len * 0.055}L0 14Z`,
        fill: "url(#ray)",
        opacity: i % 2 ? 0.5 : 0.9,
      });
    }),
  );
export const Confetti = ({ t, at, x, y, n = 60, pow = 1 }) => {
  const d = t - at;
  if (d < 0) return null;
  return el(
    "g",
    null,
    rep(n, (i) => {
      const a = -Math.PI / 2 + (rnd(i + 2) - 0.5) * 2.3,
        v = (700 + rnd(i + 70) * 1300) * pow,
        k = (1 - Math.exp(-2.4 * d)) / 2.4,
        px = x + Math.cos(a) * v * k,
        py = y + Math.sin(a) * v * k + 260 * d * d;
      return el("rect", {
        x: -9,
        y: -5,
        width: 18,
        height: 10,
        rx: 2,
        transform: `translate(${px} ${py}) rotate(${i * 40 + d * 400 * (rnd(i) - 0.5)}) scale(1 ${Math.cos(d * 9 + i)})`,
        fill: [LIME, GOLD, PAPER, RED, "#FF8A3D"][i % 5],
      });
    }),
  );
};
export const Snow = ({ t, n = 46, seed = 0 }) =>
  el(
    "g",
    null,
    rep(n, (i) => {
      const k = i + seed * 90,
        z = 0.4 + rnd(k + 5) * 0.9,
        x = rnd(k) * 1140 - 30 + Math.sin(t * 1.3 + i) * 26 * z,
        y = ((rnd(k + 9) * 2e3 + t * 190 * z) % 2e3) - 40;
      return z > 1.12
        ? el(
            "g",
            {
              transform: `translate(${x} ${y}) rotate(${t * 40 + i * 30})`,
              stroke: "#fff",
              strokeWidth: 3,
              strokeLinecap: "round",
              opacity: 0.85,
            },
            [0, 60, 120].map((a) =>
              el("path", { key: a, transform: `rotate(${a})`, d: "M-15 0H15M-10 -5L-6 0L-10 5M10 -5L6 0L10 5", fill: "none" }),
            ),
          )
        : el("circle", { cx: x, cy: y, r: 7 * z, fill: "#fff", opacity: 0.35 + z * 0.4 });
    }),
  );
export const Holly = ({ x, y, s = 1 }) =>
  el(
    "g",
    { transform: `translate(${x} ${y}) scale(${s})` },
    [-1, 1].map((d) =>
      el(
        "g",
        { key: d, transform: `scale(${d} 1) rotate(-14)` },
        el("path", {
          d: "M4 0Q14 -20 24 -12Q32 -26 44 -14Q56 -22 72 0Q56 18 44 12Q32 24 24 10Q14 18 4 0Z",
          fill: "#1E8C4E",
          stroke: "#0F5F33",
          strokeWidth: 3,
        }),
        el("path", { d: "M6 0H62", stroke: "#0F5F33", strokeWidth: 3 }),
      ),
    ),
    el("circle", { cx: -9, cy: 3, r: 11, fill: RED }),
    el("circle", { cx: 10, cy: 4, r: 11, fill: RED }),
    el("circle", { cy: -10, r: 11, fill: "#E8404C" }),
    el("circle", { cx: -3, cy: -13, r: 3, fill: "#fff", opacity: 0.8 }),
  );
export const Bell = ({ x, y, s, t }) =>
  el(
    "g",
    { transform: `translate(${x} ${y}) rotate(${Math.sin(t * 6 + x) * 12}) scale(${s})` },
    el("circle", { cy: 62, r: 9, fill: "#B8862B" }),
    el("path", { d: "M0 0Q26 2 28 32Q30 50 40 58H-40Q-30 50 -28 32Q-26 2 0 0Z", fill: GOLD }),
    el("path", { d: "M-14 14Q-20 28 -20 44", stroke: "#FFF0B8", strokeWidth: 6, fill: "none", strokeLinecap: "round" }),
  );
export const Garland = ({ y, t }) => {
  const f = (x) => y + 40 * Math.abs(Math.sin((x / 270) * Math.PI));
  return el(
    "g",
    null,
    rep(110, (i) => {
      const x = i * 10 - 5,
        a = rnd(i) * 70 - 35;
      return el("path", {
        d: `M${x} ${f(x) - 24}l${a * 0.5} 50M${x} ${f(x) - 14}l${-a * 0.7} 34`,
        stroke: ["#1E8C4E", "#126338", "#2FA866"][i % 3],
        strokeWidth: 7,
        strokeLinecap: "round",
      });
    }),
    rep(12, (i) => {
      const x = 45 + i * 90;
      return i % 3 === 1
        ? null
        : el(
            "g",
            null,
            el("circle", { cx: x, cy: f(x) + 14, r: 15, fill: i % 2 ? RED : GOLD }),
            el("circle", { cx: x - 5, cy: f(x) + 9, r: 4, fill: "#fff", opacity: 0.8 }),
          );
    }),
    [270, 810].map((x) => el("g", { key: x }, el(Bell, { x, y: y + 14, s: 0.72, t }), el(Holly, { x, y: y + 12, s: 0.8 }))),
  );
};
export const Cane = ({ x, y, rot, s = 1 }) =>
  el(
    "g",
    { transform: `translate(${x} ${y}) rotate(${rot}) scale(${s} ${Math.abs(s)})`, fill: "none", strokeLinecap: "round" },
    el("path", { d: "M0 130V0Q0 -50 42 -50Q80 -50 80 -8", stroke: "#FFFDF8", strokeWidth: 32 }),
    el("path", { d: "M0 130V0Q0 -50 42 -50Q80 -50 80 -8", stroke: RED, strokeWidth: 32, strokeDasharray: "22 24", strokeLinecap: "butt" }),
  );
export const SnowCap = ({ x0, x1, y }) => {
  const n = Math.max(3, Math.round((x1 - x0) / 74)),
    w = (x1 - x0) / n;
  let d = `M${x0} ${y + 4}Q${x0} ${y - 20} ${x0 + 26} ${y - 20}H${x1 - 26}Q${x1} ${y - 20} ${x1} ${y + 4}`;
  for (let i = n; i > 0; i--) d += `Q${x0 + (i - 0.5) * w} ${y + 16 + rnd(i) * 26} ${x0 + (i - 1) * w} ${y + 4}`;
  return el("path", { d: d + "Z", fill: "#FFFFFF" });
};
export const Sleigh = ({ t }) => {
  const x = lerp(t, [0, 1.9], [60, 1420]),
    y = 276 - Math.sin(lerp(t, [0, 1.9], [0, 3.14])) * 8;
  return (
    // Santa crosses the sky and drops the gift
    el(
      "g",
      { transform: `translate(${x} ${y}) rotate(-5)` },
      rep(14, (i) =>
        el("circle", {
          cx: -190 - i * 26,
          cy: 20 + Math.sin(i * 1.3 + t * 9) * 14,
          r: 7 - i * 0.4,
          fill: "#FFE7A6",
          opacity: 0.9 - i * 0.06,
        }),
      ),
      el("path", { d: "M-60 -8L200 -14", stroke: GOLD, strokeWidth: 4 }),
      el("circle", { cx: -128, cy: -34, r: 36, fill: "#7A4A22" }),
      el("path", {
        d: "M-170 -20Q-176 34 -120 38H-52Q-24 36 -22 -12Q-44 6 -70 -4H-140Q-160 -4 -170 -20Z",
        fill: RED,
        stroke: GOLD,
        strokeWidth: 5,
      }),
      el("path", {
        d: "M-166 58H-30Q-6 58 -4 36M-130 40V58M-64 40V58",
        stroke: GOLD,
        strokeWidth: 6,
        fill: "none",
        strokeLinecap: "round",
      }),
      el("path", { d: "M-104 0Q-104 -46 -76 -46Q-48 -46 -48 0Z", fill: "#D3222F" }),
      el("circle", { cx: -74, cy: -60, r: 19, fill: "#E0AC84" }),
      el("path", { d: "M-94 -58Q-92 -24 -72 -26Q-54 -26 -55 -58Q-74 -44 -94 -58Z", fill: "#fff" }),
      el("path", { d: "M-94 -68Q-92 -104 -62 -96Q-92 -92 -54 -68Z", fill: RED }),
      el("rect", { x: -98, y: -74, width: 48, height: 12, rx: 6, fill: "#fff" }),
      el("path", { d: `M-60 -30L-22 ${-52 + Math.sin(t * 14) * 12}`, stroke: RED, strokeWidth: 14, strokeLinecap: "round" }),
      [60, 180].map((q, i) => {
        const g = Math.sin(t * 16 + i * 2) * 14;
        return el(
          "g",
          { key: q, transform: `translate(${q} -8)` },
          el("path", {
            d: `M-26 10L${-40 - g} 44M-14 12L${-10 + g} 46M22 10L${36 + g} 42M30 6L${54 - g} 34`,
            stroke: "#6B3F22",
            strokeWidth: 8,
            strokeLinecap: "round",
          }),
          el("ellipse", { rx: 42, ry: 19, fill: "#8A5530" }),
          el("path", { d: "M28 -4L50 -42L66 -34L46 8Z", fill: "#8A5530" }),
          el("ellipse", { cx: 66, cy: -42, rx: 21, ry: 12, fill: "#9C6338", transform: "rotate(12 66 -42)" }),
          el("path", {
            d: "M54 -52Q42 -72 54 -88M48 -72L36 -80M60 -52Q58 -74 72 -86M62 -72L74 -72",
            stroke: "#D9B98C",
            strokeWidth: 5,
            fill: "none",
            strokeLinecap: "round",
          }),
          el("circle", { cx: 86, cy: -38, r: 7, fill: i ? "#FF3B46" : "#2A1810" }),
          el("circle", { cx: 68, cy: -46, r: 3, fill: "#1B1010" }),
          el("path", { d: "M22 -14L38 8", stroke: RED, strokeWidth: 8 }),
        );
      }),
    )
  );
};
export const Bow = () =>
  el(
    "g",
    null,
    el("path", {
      d: "M0 0C-50 70 -96 84 -130 74L-112 48L-140 30C-90 40 -50 20 0 0ZM0 0C50 70 96 84 130 74L112 48L140 30C90 40 50 20 0 0Z",
      fill: "#A31420",
    }),
    el("path", { d: "M0 -6C-40 -96 -150 -110 -156 -44C-160 10 -60 18 0 -6Z", fill: RED }),
    el("path", { d: "M0 -6C40 -96 150 -110 156 -44C160 10 60 18 0 -6Z", fill: RED }),
    el("path", {
      d: "M-14 -14C-50 -66 -112 -76 -120 -44C-120 -16 -60 -8 -14 -14ZM14 -14C50 -66 112 -76 120 -44C120 -16 60 -8 14 -14Z",
      fill: "#8E101B",
    }),
    el("path", {
      d: "M-40 -62C-80 -88 -128 -84 -142 -56M40 -62C80 -88 128 -84 142 -56",
      stroke: "#F7808A",
      strokeWidth: 6,
      fill: "none",
      strokeLinecap: "round",
    }),
    el("rect", { x: -28, y: -36, width: 56, height: 56, rx: 18, fill: "#E23542" }),
    el("path", { d: "M-12 -28V10M10 -28V10", stroke: "#A31420", strokeWidth: 5, strokeLinecap: "round" }),
  );
export const Lid = ({ w }) =>
  el(
    "g",
    null,
    el("rect", { x: -w / 2 - 22, y: -84, width: w + 44, height: 92, rx: 12, fill: "url(#lid)" }),
    el("rect", { x: -w / 2 - 22, y: -10, width: w + 44, height: 18, rx: 9, fill: "#0A5B36" }),
    el("path", { d: `M${-w / 2 - 8} -72H${w / 2 + 8}`, stroke: "#7DF0B4", strokeWidth: 6, strokeLinecap: "round", opacity: 0.55 }),
    el("rect", { x: -w * 0.07, y: -84, width: w * 0.14, height: 92, fill: RED }),
    el("g", { transform: `translate(0 -92) scale(${w / 620})` }, el(Bow, null)),
  );
export const Box = ({ x, y, w, h, t, open, lid, sq = 1 }) =>
  el(
    "g",
    { transform: `translate(${x} ${y + h}) scale(${2 - sq} ${sq}) translate(0 ${-h})` },
    el("ellipse", { cx: 0, cy: h, rx: w * 0.58, ry: 26, fill: "#000", opacity: 0.35 }),
    open &&
      el(
        "g",
        null,
        el("path", { d: `M${-w / 2} 4L${-w / 2 + 46} -64H${w / 2 - 46}L${w / 2} 4Z`, fill: "#06321E" }),
        el("path", {
          d: `M${-w / 2 + 20} 4L${-w / 2 + 60} -52H${w / 2 - 60}L${w / 2 - 20} 4Z`,
          fill: "#FFF0B8",
          opacity: 0.85 + 0.15 * Math.sin(t * 9),
        }),
      ),
    el("rect", { x: -w / 2, y: 0, width: w, height: h, rx: 10, fill: "url(#box)" }),
    rep(18, (i) =>
      el("path", {
        transform: `translate(${-w / 2 + 50 + (i % 6) * ((w - 100) / 5)} ${70 + Math.floor(i / 6) * 100 + (i % 2) * 46}) scale(.8)`,
        d: "M0 -16Q2 -2 16 0Q2 2 0 16Q-2 2 -16 0Q-2 -2 0 -16Z",
        fill: "#7DF0B4",
        opacity: i % 6 === 2 || i % 6 === 3 ? 0 : 0.35,
      }),
    ),
    el("rect", { x: -w * 0.065, y: 0, width: w * 0.13, height: h, fill: RED }),
    el("path", { d: `M${-w * 0.045} 0V${h}M${w * 0.045} 0V${h}`, stroke: GOLD, strokeWidth: 5 }),
    el("rect", { x: -w / 2, y: 0, width: w, height: 16, fill: "#063F25", opacity: 0.6 }),
    open && el(SnowCap, { x0: -w / 2 - 8, x1: w / 2 + 8, y: 8 }),
    lid !== void 0 && el("g", { transform: lid }, el(Lid, { w })),
  );
const SAREE = ["#C2185B", "#F28C13", "#1F7A8C", "#7B2D8B", "#D3222F", "#2E9E5B", "#E9B949", "#3A56B0"];
export const Shelves = ({ kind, y0 = 640, rows = 4, gap = 210, wood = "#6B3F22" }) =>
  el(
    "g",
    null,
    rep(rows, (r) => {
      const y = y0 + r * gap;
      return el(
        "g",
        null,
        kind === "saree" &&
          rep(8, (c) => {
            const x = 22 + c * 132,
              n = 3 + ((r + c) % 2);
            return rep(n, (k) => {
              const f = SAREE[(r * 3 + c * 2 + k) % 8];
              return el(
                "g",
                null,
                el("rect", { x, y: y - 34 * (k + 1), width: 112, height: 31, rx: 9, fill: f }),
                el("rect", { x: x + 78, y: y - 34 * (k + 1), width: 12, height: 31, fill: GOLD, opacity: 0.85 }),
              );
            });
          }),
        kind === "cafe" &&
          rep(9, (c) => {
            const x = 60 + c * 120,
              k = (r * 2 + c) % 4;
            return k === 0
              ? el("path", { d: `M${x - 28} ${y - 70}H${x + 28}L${x + 18} ${y}H${x - 18}Z`, fill: "#B8683B" })
              : k === 1
                ? el(
                    "g",
                    null,
                    el("rect", { x: x - 30, y: y - 100, width: 60, height: 100, rx: 12, fill: "#EBD9B4" }),
                    el("rect", { x: x - 34, y: y - 114, width: 68, height: 22, rx: 8, fill: "#12613F" }),
                    el("rect", { x: x - 22, y: y - 66, width: 44, height: 34, fill: "#12613F" }),
                  )
                : k === 2
                  ? el(
                      "g",
                      { fill: "#F7F5F2" },
                      el("rect", { x: x - 28, y: y - 50, width: 50, height: 50, rx: 10 }),
                      el("path", { d: `M${x + 20} ${y - 40}q24 2 0 28`, stroke: "#F7F5F2", strokeWidth: 8, fill: "none" }),
                    )
                  : el(
                      "g",
                      null,
                      el("rect", { x: x - 26, y: y - 40, width: 52, height: 40, rx: 6, fill: "#C46A3A" }),
                      el("path", { d: `M${x} ${y - 40}q-40 -30 -26 -70q26 20 26 70q4 -60 34 -74q10 50 -34 74`, fill: "#2E9E5B" }),
                    );
          }),
        kind === "kirana" &&
          rep(9, (c) => {
            const x = 60 + c * 120,
              k = (r + c) % 3,
              f = ["#E08A1E", "#C9A24B", "#8C3B1E", "#D9C08A", "#7A9A3A"][(r * 2 + c) % 5];
            return k === 0
              ? el(
                  "g",
                  null,
                  el("rect", { x: x - 38, y: y - 110, width: 76, height: 110, rx: 14, fill: "#DDEBE6", opacity: 0.55 }),
                  el("rect", { x: x - 33, y: y - 76, width: 66, height: 72, rx: 10, fill: f }),
                  el("rect", { x: x - 40, y: y - 126, width: 80, height: 24, rx: 8, fill: RED }),
                )
              : k === 1
                ? el(
                    "g",
                    null,
                    el("rect", { x: x - 42, y: y - 96, width: 84, height: 96, rx: 6, fill: f }),
                    el("rect", { x: x - 42, y: y - 68, width: 84, height: 34, fill: "#F7F5F2", opacity: 0.9 }),
                  )
                : rep(3, (q) =>
                    el("rect", {
                      x: x - 42,
                      y: y - 34 * (q + 1),
                      width: 84,
                      height: 31,
                      rx: 5,
                      fill: ["#2E7D9E", "#D8573A", "#E9B949"][q],
                    }),
                  );
          }),
        el("rect", { x: -10, y, width: 1100, height: 20, fill: wood }),
        el("rect", { x: -10, y: y + 20, width: 1100, height: 16, fill: "#000", opacity: 0.25 }),
      );
    }),
  );
export const Night = ({ t }) =>
  el(
    "g",
    null,
    el("rect", { width: 1080, height: 1920, fill: "url(#bgNight)" }),
    el("rect", { x: 56, y: 560, width: 560, height: 760, rx: 24, fill: "#0C1430" }),
    el("clipPath", { id: "win" }, el("rect", { x: 76, y: 580, width: 520, height: 720, rx: 14 })),
    el(
      "g",
      { clipPath: "url(#win)" },
      el("rect", { x: 76, y: 580, width: 520, height: 720, fill: "#1B2A63" }),
      rep(26, (i) =>
        el("circle", {
          cx: 80 + rnd(i) * 510,
          cy: 585 + rnd(i + 40) * 420,
          r: 2 + rnd(i + 7) * 2.5,
          fill: "#fff",
          opacity: 0.35 + 0.6 * Math.abs(Math.sin(t * 2 + i)),
        }),
      ),
      el(Glow, { x: 490, y: 690, r: 150, c: "moon" }),
      el("circle", { cx: 490, cy: 690, r: 48, fill: "#FFF6D8" }),
      el("circle", { cx: 508, cy: 678, r: 42, fill: "#1B2A63" }),
      [
        [70, 1050, 90],
        [170, 980, 110],
        [290, 1080, 80],
        [380, 1010, 100],
        [490, 1060, 110],
      ].map(([x, y, w], i) =>
        el(
          "g",
          { key: i },
          el("rect", { x, y, width: w, height: 300, fill: "#101A42" }),
          rep(8, (k) =>
            el("rect", {
              x: x + 14 + (k % 2) * (w / 2 - 6),
              y: y + 20 + Math.floor(k / 2) * 46,
              width: 20,
              height: 24,
              fill: "#FFD36B",
              opacity: rnd(i * 9 + k) > 0.45 ? 0.85 : 0.1,
            }),
          ),
        ),
      ),
    ),
    el("path", { d: "M336 580V1300M76 940H596", stroke: "#0C1430", strokeWidth: 16 }),
  );
export const Tree = ({ x, y, s, t }) =>
  el(
    "g",
    { transform: `translate(${x} ${y}) scale(${s})` },
    el("rect", { x: -26, y: 380, width: 52, height: 90, fill: "#5B3420" }),
    [
      [0, 130, 250],
      [110, 175, 230],
      [230, 225, 220],
    ]
      .map(([yy, w, h], i) =>
        el(
          "g",
          { key: i },
          el("path", {
            d: `M0 ${yy - 60}L${w} ${yy + h - 60}Q0 ${yy + h - 20} ${-w} ${yy + h - 60}Z`,
            fill: ["#1E8C4E", "#187A43", "#126338"][i],
          }),
        ),
      )
      .reverse(),
    rep(16, (i) => {
      const k = i / 16,
        w = 30 + k * 160;
      return el("circle", {
        cx: Math.sin(i * 2.4) * w,
        cy: 20 + k * 350,
        r: 11,
        fill: ["#FFD36B", RED, "#F7F5F2", "#FF8A3D"][i % 4],
        opacity: 0.6 + 0.4 * Math.sin(t * 5 + i),
      });
    }),
    el("path", {
      transform: "translate(0 -66) scale(1.6)",
      d: "M0 -26L7 -8L26 -8L11 4L16 22L0 11L-16 22L-11 4L-26 -8L-7 -8Z",
      fill: "#FFD34D",
    }),
  );
export const Cursor = ({ x, y, s = 1 }) =>
  el("path", {
    transform: `translate(${x} ${y}) scale(${s})`,
    d: "M0 0L0 50L13 39L22 60L33 55L24 35L41 34Z",
    fill: INK,
    stroke: "#fff",
    strokeWidth: 5,
    strokeLinejoin: "round",
  });
export const Bot = ({ x, y, s, t, hat }) =>
  el(
    "g",
    { transform: `translate(${x} ${y + Math.sin(t * 4) * 10}) scale(${s}) rotate(${Math.sin(t * 3) * 4})` },
    el(Glow, { x: 0, y: 10, r: 190, c: "green" }),
    el("rect", { x: -66, y: 74, width: 132, height: 86, rx: 36, fill: "#E9F4EE" }),
    el("circle", { cy: 116, r: 17, fill: LIME }),
    el("path", {
      d: "M-66 104Q-112 100 -112 60M66 104Q112 100 116 50",
      stroke: "#CFE3D8",
      strokeWidth: 24,
      fill: "none",
      strokeLinecap: "round",
    }),
    el("rect", { x: -104, y: -70, width: 208, height: 146, rx: 62, fill: "#F7FBF8" }),
    el("rect", { x: -104, y: 20, width: 208, height: 56, rx: 28, fill: "#CFE3D8", opacity: 0.6 }),
    el("rect", { x: -80, y: -44, width: 160, height: 96, rx: 44, fill: "#0B1F16" }),
    [-34, 34].map((q) =>
      el("path", { key: q, d: `M${q - 17} 2Q${q} -24 ${q + 17} 2`, stroke: LIME, strokeWidth: 11, fill: "none", strokeLinecap: "round" }),
    ),
    el("path", { d: "M-17 24Q0 38 17 24", stroke: LIME, strokeWidth: 8, fill: "none", strokeLinecap: "round" }),
    hat && el("g", { transform: "translate(0 44) scale(.92)" }, el(SantaHat, { sway: Math.sin(t * 5) * 8 })),
  );
const G = ({ id, s, r, x2 = 0 }) => {
  const st = s.map(([o, c, a = 1], i) => el("stop", { key: i, offset: o, stopColor: c, stopOpacity: a }));
  return r ? el("radialGradient", { id }, st) : el("linearGradient", { id, x1: "0", y1: "0", x2, y2: x2 ? 0 : 1 }, st);
};
export const Defs = () =>
  el(
    "defs",
    null,
    el(G, {
      r: true,
      id: "glow-warm",
      s: [
        [0, "#FFD98A", 0.75],
        [0.4, "#FFC45A", 0.28],
        [1, "#FFC45A", 0],
      ],
    }),
    el(G, {
      r: true,
      id: "glow-moon",
      s: [
        [0, "#FFF6D8", 0.6],
        [1, "#FFF6D8", 0],
      ],
    }),
    el(G, {
      r: true,
      id: "glow-green",
      s: [
        [0, LIME, 0.5],
        [1, LIME, 0],
      ],
    }),
    el(G, {
      id: "ray",
      x2: 1,
      s: [
        [0, "#FFF0B8", 0.7],
        [1, "#FFE08A", 0],
      ],
    }),
    el(G, {
      id: "box",
      s: [
        [0, "#17A966"],
        [1, "#0B6B40"],
      ],
    }),
    el(G, {
      id: "lid",
      s: [
        [0, "#22C27A"],
        [1, "#12965A"],
      ],
    }),
    el(G, {
      id: "wood",
      s: [
        [0, "#8A4E28"],
        [1, "#4A2613"],
      ],
    }),
    el(G, {
      id: "uxhero",
      x2: 1,
      s: [
        [0, "#12965A"],
        [1, "#3DE08A"],
      ],
    }),
    el(G, {
      id: "bgDusk",
      s: [
        [0, "#141B45"],
        [0.35, "#5A2A6B"],
        [0.6, "#C2553F"],
      ],
    }),
    el(G, {
      id: "bgPlum",
      s: [
        [0, "#4A0A18"],
        [1, "#8E1626"],
      ],
    }),
    el(G, {
      id: "bgCafe",
      s: [
        [0, "#10352B"],
        [1, "#2C6A4F"],
      ],
    }),
    el(G, {
      id: "bgAmber",
      s: [
        [0, "#4A1410"],
        [1, "#A3392A"],
      ],
    }),
    el(G, {
      id: "bgNight",
      s: [
        [0, "#0E1333"],
        [1, "#2A2E6B"],
      ],
    }),
    el(G, {
      id: "bgStudio",
      s: [
        [0, "#0B3B3A"],
        [1, "#1F7F73"],
      ],
    }),
    el(G, {
      id: "bgFinal",
      s: [
        [0, "#081C2E"],
        [0.5, "#0F4A3A"],
        [1, "#0B2A1D"],
      ],
    }),
    el(G, {
      id: "topShade",
      s: [
        [0, INK, 0.88],
        [0.22, INK, 0.62],
        [0.38, INK, 0],
      ],
    }),
    el(G, {
      id: "botShade",
      s: [
        [0.55, INK, 0],
        [0.8, INK, 0.55],
        [1, INK, 0.7],
      ],
    }),
    el(G, {
      id: "capShade",
      s: [
        [0.62, INK, 0],
        [0.71, INK, 0.5],
        [0.8, INK, 0.45],
        [0.86, INK, 0],
      ],
    }),
  );
