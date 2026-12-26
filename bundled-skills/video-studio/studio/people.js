// Drawn people, no photos. A person's origin is the point between the eyes. Every function returns SVG text.
import { h as el, theme } from "./svg.js";
const LOOK = {
  meera: { skin: "#C98A5E", shade: "#A96A44", lip: "#A8303F", iris: "#3A1F12", hair: "#1C1216", hi: "#4A2E33", woman: true },
  arjun: { skin: "#B5764B", shade: "#935A35", lip: "#8C4438", iris: "#2C180E", hair: "#17110F", hi: "#43322A" },
  gurpreet: { skin: "#D09A6E", shade: "#B07A50", lip: "#9A5246", iris: "#3B2415", hair: "#D9D3CC", hi: "#F6F2EC" },
  zoya: { skin: "#DDA67C", shade: "#BD8259", lip: "#B9505A", iris: "#4A2A16", hair: "#33201C", hi: "#6B4438", woman: true },
  kavya: { skin: "#A5693F", shade: "#84502D", lip: "#9C3038", iris: "#24130B", hair: "#1A1214", hi: "#4B3336", woman: true },
};
// Skin 1 (light) to 6 (deep): skin, shade, lip
const SKIN = [
  ["#F6D3BC", "#DDAE92", "#C4606A"],
  ["#EBBB98", "#CF9772", "#B9505A"],
  ["#D69F74", "#B67E54", "#A8464C"],
  ["#B97F54", "#96603A", "#94403F"],
  ["#8F5B3A", "#6F4227", "#7E3634"],
  ["#663E28", "#4A2A19", "#6B2E30"],
];
const HAIR = {
  black: ["#1B1517", "#4A3A3C"],
  brown: ["#4A2E20", "#7A5240"],
  blonde: ["#D9A84E", "#F2D188"],
  red: ["#A5431F", "#D3703F"],
  grey: ["#A9A6A3", "#D9D6D2"],
  white: ["#E6E2DC", "#FFFFFF"],
};
const FACE =
  "M-100 -30C-104 40 -88 86 -54 116C-30 138 30 138 54 116C88 86 104 40 100 -30C100 -110 60 -140 0 -140C-60 -140 -100 -110 -100 -30Z";
const FACE_W =
  "M-97 -30C-101 36 -84 80 -48 114C-24 136 24 136 48 114C84 80 101 36 97 -30C97 -110 60 -140 0 -140C-60 -140 -97 -110 -97 -30Z";
const BODY = "M-58 166C-112 190 -178 200 -206 262C-232 340 -236 600 -236 1000L236 1000C236 600 232 340 206 262C178 200 112 190 58 166Z";
const Eye = ({ x, l, open, gx, gy, id }) => {
  const side = Math.sign(x);
  if (open < 0.25) {
    return el("path", {
      d: `M${x - 24} 4Q${x} ${18} ${x + 24} 4`,
      fill: "none",
      stroke: "#1B1010",
      strokeWidth: 6,
      strokeLinecap: "round",
    });
  }
  const almond = "M-25 3C-14 -17 12 -18 25 0C14 16 -13 17 -25 3Z";
  return el(
    "g",
    { transform: `translate(${x} 2) scale(${side} ${open})` },
    el("clipPath", { id }, el("path", { d: almond })),
    el("path", { d: almond, fill: "#FFFBF6" }),
    el(
      "g",
      { clipPath: `url(#${id})` },
      el("circle", { cx: gx * side, cy: gy - 1, r: 14, fill: l.iris }),
      el("circle", { cx: gx * side, cy: gy - 1, r: 10, fill: "#6B3D22", opacity: 0.55 }),
      el("circle", { cx: gx * side, cy: gy - 1, r: 6.5, fill: "#0B0605" }),
      el("circle", { cx: gx * side + 5 * side, cy: gy - 7, r: 4.6, fill: "#fff" }),
      el("circle", { cx: gx * side - 5 * side, cy: gy + 5, r: 2.2, fill: "#fff", opacity: 0.8 }),
      el("path", { d: "M-26 -18H26V-9Q0 -15 -26 -2Z", fill: "#000", opacity: 0.18 }),
    ),
    el("path", {
      d: "M-26 4C-14 -18 12 -19 26 0",
      fill: "none",
      stroke: "#1B1010",
      strokeWidth: l.woman ? 6.5 : 4.5,
      strokeLinecap: "round",
    }),
    l.woman &&
      el("path", {
        d: "M22 -4Q31 -7 37 -15M17 -10Q25 -15 29 -22",
        fill: "none",
        stroke: "#1B1010",
        strokeWidth: 4.5,
        strokeLinecap: "round",
      }),
    el("path", { d: "M-21 -17C-10 -27 12 -28 23 -14", fill: "none", stroke: l.shade, strokeWidth: 3, strokeLinecap: "round" }),
    el("path", { d: "M-16 15Q2 22 18 11", fill: "none", stroke: l.shade, strokeWidth: 2.5, strokeLinecap: "round", opacity: 0.7 }),
  );
};
const Mouth = ({ l, smile, talk, id }) => {
  const c = 84 - smile * 8,
    m = 84 + smile * 17;
  if (talk < 0.12) {
    return el(
      "g",
      { fill: "none", strokeLinecap: "round" },
      el("path", { d: `M-28 ${c}Q0 ${m + 4} 28 ${c}`, stroke: l.lip, strokeWidth: 8 }),
      el("path", { d: `M-28 ${c}Q0 ${m} 28 ${c}`, stroke: "#5A1F1F", strokeWidth: 3 }),
    );
  }
  const w = 36 - (1 - Math.max(smile, 0)) * 14,
    h = 12 + talk * 26;
  const shape = `M${-w} ${c}Q0 ${c + 9 * smile} ${w} ${c}Q${w * 0.72} ${c + h} 0 ${c + h + 3}Q${-w * 0.72} ${c + h} ${-w} ${c}Z`;
  return el(
    "g",
    null,
    el("clipPath", { id }, el("path", { d: shape })),
    el("path", { d: shape, fill: "#4E1216", stroke: l.lip, strokeWidth: 6, strokeLinejoin: "round" }),
    el(
      "g",
      { clipPath: `url(#${id})` },
      el("ellipse", { cx: 0, cy: c + h + 4, rx: w * 0.62, ry: h * 0.4, fill: "#D8626B" }),
      el("path", { d: `M${-w} ${c - 8}H${w}V${c + 5}Q0 ${c + 18 * Math.max(smile, 0.4)} ${-w} ${c + 5}Z`, fill: "#FFFDF8" }),
    ),
    smile > 0.4 &&
      el("path", {
        d: `M${-w - 8} ${c - 7}q-5 6 -2 12M${w + 8} ${c - 7}q5 6 2 12`,
        stroke: l.shade,
        strokeWidth: 3.5,
        fill: "none",
        strokeLinecap: "round",
      }),
  );
};
export const Flower = ({ x, y, r, c = "#F59A1B", c2 = "#FFC640" }) =>
  el(
    "g",
    { transform: `translate(${x} ${y})` },
    Array.from({ length: 9 }, (_, i) =>
      el("circle", { key: i, cx: Math.cos((i / 9) * 6.283) * r * 0.62, cy: Math.sin((i / 9) * 6.283) * r * 0.62, r: r * 0.42, fill: c }),
    ),
    el("circle", { r: r * 0.62, fill: c2 }),
    el("circle", { r: r * 0.3, fill: c }),
  );
const HairBack = ({ who, l }) => {
  if (who === "meera")
    return el("path", {
      d: "M-108 0C-126 -110 -80 -176 0 -176C80 -176 126 -110 108 0C110 50 96 104 60 150Q0 170 -60 150C-96 104 -110 50 -108 0Z",
      fill: l.hair,
    });
  if (who === "zoya")
    return el(
      "g",
      null,
      el("path", {
        d: "M-106 -40C-128 -150 -60 -182 0 -182C60 -182 128 -150 108 -40C118 40 156 90 142 170C150 230 134 290 104 318C96 250 60 190 0 190C-60 190 -96 250 -104 318C-134 290 -150 230 -142 170C-156 90 -118 40 -106 -40Z",
        fill: l.hair,
      }),
      el("path", {
        d: "M-120 90C-132 150 -128 210 -116 262M122 90C134 150 130 210 118 262",
        stroke: l.hi,
        strokeWidth: 6,
        fill: "none",
        strokeLinecap: "round",
      }),
    );
  if (who === "kavya") {
    const pts = [
      [-116, 20, 36],
      [-114, -44, 38],
      [-94, -100, 42],
      [-52, -138, 42],
      [0, -150, 42],
      [52, -138, 42],
      [94, -100, 42],
      [114, -44, 38],
      [116, 20, 36],
      [-122, 82, 38],
      [122, 82, 38],
      [-128, 146, 40],
      [128, 146, 40],
      [-124, 210, 38],
      [124, 210, 38],
      [-108, 262, 28],
      [108, 262, 28],
      [-86, 120, 40],
      [86, 120, 40],
      [-84, 190, 36],
      [84, 190, 36],
    ];
    return el(
      "g",
      null,
      pts.map(([x, y, r], i) => el("circle", { key: i, cx: x, cy: y, r, fill: l.hair })),
      el("rect", { x: -110, y: -130, width: 220, height: 230, fill: l.hair }),
      pts.slice(0, 17).map(([x, y, r], i) =>
        el("path", {
          key: i,
          d: `M${x - r * 0.45} ${y - r * 0.1}a${r * 0.45} ${r * 0.45} 0 0 1 ${r * 0.8} ${-r * 0.2}`,
          stroke: l.hi,
          strokeWidth: 5,
          fill: "none",
          strokeLinecap: "round",
        }),
      ),
    );
  }
  return null;
};
const HairFront = ({ who, l }) => {
  switch (who) {
    case "meera":
      return el(
        "g",
        null,
        el("path", {
          d: "M0 -126C-42 -118 -86 -78 -100 6C-122 -58 -112 -168 0 -172C112 -168 122 -58 100 6C86 -78 42 -118 0 -126Z",
          fill: l.hair,
        }),
        el("path", {
          d: "M-22 -160C-62 -148 -88 -112 -96 -70M22 -160C62 -148 88 -112 96 -70",
          stroke: l.hi,
          strokeWidth: 5,
          fill: "none",
          strokeLinecap: "round",
        }),
        el("path", { d: "M0 -168V-104", stroke: "#E9B949", strokeWidth: 4 }),
        el("circle", { cy: -98, r: 9, fill: "#E9B949" }),
        el("circle", { cy: -98, r: 4.5, fill: "#C2203A" }),
      );
    case "arjun":
      return el(
        "g",
        null,
        el("path", {
          d: "M-102 6C-116 -44 -124 -124 -74 -162C-40 -204 66 -206 98 -160C126 -122 114 -44 102 6C98 -40 94 -66 80 -88C44 -66 -24 -70 -58 -100C-84 -78 -98 -40 -102 6Z",
          fill: l.hair,
        }),
        el("path", {
          d: "M-60 -148C-20 -182 48 -182 80 -146M-40 -128C0 -152 50 -150 84 -120",
          stroke: l.hi,
          strokeWidth: 6,
          fill: "none",
          strokeLinecap: "round",
        }),
      );
    case "gurpreet":
      return el(
        "g",
        null,
        el("path", {
          d: "M-112 -14C-146 -120 -96 -222 0 -222C96 -222 146 -120 112 -14C84 -72 34 -98 0 -110C-34 -98 -84 -72 -112 -14Z",
          fill: "#B3202E",
        }),
        el("path", {
          d: "M0 -110C-34 -98 -84 -72 -112 -14C-124 -48 -126 -78 -120 -108C-80 -112 -30 -124 0 -150C30 -124 80 -112 120 -108C126 -78 124 -48 112 -14C84 -72 34 -98 0 -110Z",
          fill: "#CF3340",
        }),
        el("path", {
          d: "M-118 -100C-70 -112 -30 -136 0 -164C30 -136 70 -112 118 -100M-112 -138C-66 -142 -26 -164 0 -190C26 -164 66 -142 112 -138M-117 -62C-80 -88 -36 -108 0 -130C36 -108 80 -88 117 -62",
          stroke: "#87131F",
          strokeWidth: 5,
          fill: "none",
          strokeLinecap: "round",
        }),
        el("path", {
          d: "M-92 -160C-60 -164 -26 -184 -8 -208",
          stroke: "#F0707A",
          strokeWidth: 5,
          fill: "none",
          strokeLinecap: "round",
          opacity: 0.7,
        }),
      );
    case "zoya":
      return el(
        "g",
        null,
        el("path", {
          d: "M-34 -128C-62 -104 -90 -60 -100 24C-124 -50 -120 -172 0 -174C118 -172 124 -50 100 24C96 -50 66 -108 -34 -128Z",
          fill: l.hair,
        }),
        el("path", { d: "M-20 -150C40 -146 84 -112 98 -52", stroke: l.hi, strokeWidth: 6, fill: "none", strokeLinecap: "round" }),
      );
    case "kavya": {
      const f = [
        [-84, -78, 30],
        [-56, -112, 34],
        [-10, -126, 36],
        [38, -118, 34],
        [76, -90, 32],
        [96, -46, 22],
        [-100, -34, 22],
      ];
      return el(
        "g",
        null,
        f.map(([x, y, r], i) => el("circle", { key: i, cx: x, cy: y, r, fill: l.hair })),
        f.slice(0, 5).map(([x, y, r], i) =>
          el("path", {
            key: i,
            d: `M${x - r * 0.5} ${y}a${r * 0.5} ${r * 0.5} 0 0 1 ${r} 0`,
            stroke: l.hi,
            strokeWidth: 5,
            fill: "none",
            strokeLinecap: "round",
          }),
        ),
      );
    }
  }
};
const Beard = ({ who, l }) => {
  if (who === "arjun")
    return el(
      "g",
      null,
      el("path", {
        d: "M-101 6C-104 74 -84 112 -52 132C-26 150 26 150 52 132C84 112 104 74 101 6C94 44 82 62 60 66C32 56 -32 56 -60 66C-82 62 -94 44 -101 6Z",
        fill: l.hair,
      }),
      el("path", { d: "M-46 122Q0 146 46 122", stroke: l.hi, strokeWidth: 4, fill: "none", strokeLinecap: "round" }),
    );
  if (who === "gurpreet")
    return el(
      "g",
      null,
      el("path", {
        d: "M-102 0C-114 96 -92 196 0 212C92 196 114 96 102 0C96 44 74 62 54 66C26 56 -26 56 -54 66C-74 62 -96 44 -102 0Z",
        fill: "#E9E4DD",
      }),
      el("path", {
        d: "M-78 80C-76 130 -50 172 -20 190M78 80C76 130 50 172 20 190M-44 122C-36 152 -20 172 -4 182M44 122C36 152 20 172 8 182",
        stroke: "#BDB5AB",
        strokeWidth: 4.5,
        fill: "none",
        strokeLinecap: "round",
      }),
    );
  return null;
};
const Outfit = ({ who, l }) => {
  switch (who) {
    case "meera":
      return el(
        "g",
        null,
        el("rect", { x: -260, y: 150, width: 520, height: 900, fill: "#0F7A54" }),
        el("path", { d: "M-66 160Q0 306 66 160Z", fill: l.skin }),
        el("path", { d: "M-68 164Q0 312 68 164", fill: "none", stroke: "#E9B949", strokeWidth: 8 }),
        el("path", { d: "M-150 180C-60 300 60 470 260 620V1000H-260V250Z", fill: "#C2185B" }),
        el("path", { d: "M-150 184C-60 304 60 474 262 624", stroke: "#E9B949", strokeWidth: 26, fill: "none" }),
        el("path", {
          d: "M-150 184C-60 304 60 474 262 624",
          stroke: "#8E0F40",
          strokeWidth: 5,
          strokeDasharray: "3 15",
          fill: "none",
          strokeLinecap: "round",
        }),
        el("path", {
          d: "M-190 240C-150 380 -70 560 40 800M-222 300C-200 460 -140 640 -60 820",
          stroke: "#99104A",
          strokeWidth: 6,
          fill: "none",
          opacity: 0.7,
        }),
        [
          [-150, 320],
          [-110, 440],
          [-180, 460],
          [-30, 480],
          [-60, 580],
          [60, 610],
          [-150, 580],
          [30, 700],
        ].map(([x, y], i) =>
          el(
            "g",
            { key: i, fill: "#F3CB66" },
            el("circle", { cx: x, cy: y, r: 6 }),
            el("circle", { cx: x, cy: y - 12, r: 3 }),
            el("circle", { cx: x, cy: y + 12, r: 3 }),
            el("circle", { cx: x - 12, cy: y, r: 3 }),
            el("circle", { cx: x + 12, cy: y, r: 3 }),
          ),
        ),
        el("path", {
          d: "M-50 176Q0 262 50 176",
          fill: "none",
          stroke: "#E9B949",
          strokeWidth: 6,
          strokeDasharray: "1 10",
          strokeLinecap: "round",
        }),
        el("circle", { cy: 226, r: 11, fill: "#E9B949" }),
        el("circle", { cy: 226, r: 5, fill: "#C2203A" }),
      );
    case "arjun":
      return el(
        "g",
        null,
        el("rect", { x: -260, y: 150, width: 520, height: 900, fill: "#EFE7DA" }),
        el("path", { d: "M-58 162Q0 240 58 162Z", fill: l.skin }),
        el("path", { d: "M-60 162Q0 246 60 162", fill: "none", stroke: "#CFC3AF", strokeWidth: 9 }),
        el("path", { d: "M-120 1000V300Q-120 280 -100 280H100Q120 280 120 300V1000Z", fill: "#12613F" }),
        el("path", { d: "M-104 286L-78 178M104 286L78 178", stroke: "#12613F", strokeWidth: 24 }),
        el("path", { d: "M-104 298H104", stroke: "#3DE08A", strokeWidth: 5, strokeDasharray: "12 9" }),
        el(
          "g",
          {
            transform: "translate(0 372)",
            fill: "none",
            stroke: "#F7F5F2",
            strokeWidth: 8,
            strokeLinecap: "round",
            strokeLinejoin: "round",
          },
          el("path", { d: "M-30 -14H26V12Q26 34 4 34H-8Q-30 34 -30 12Z" }),
          el("path", { d: "M26 -6q20 0 20 14t-22 14" }),
          el("path", { d: "M-14 -30q8 -10 0 -20M8 -30q8 -10 0 -20", strokeWidth: 6 }),
        ),
      );
    case "gurpreet":
      return el(
        "g",
        null,
        el("rect", { x: -260, y: 150, width: 520, height: 900, fill: "#F3E9D6" }),
        el("path", { d: "M-60 160L-26 1000H-260V180Z M60 160L26 1000H260V180Z", fill: "#23415E" }),
        el("path", { d: "M-60 162L-28 1000M60 162L28 1000", stroke: "#16293D", strokeWidth: 7 }),
        [250, 330, 410, 490].map((y) => el("circle", { key: y, cy: y, r: 8, fill: "#C9A24B" })),
        el("path", { d: "M96 330H176V346H96Z", fill: "#16293D" }),
        el("path", { d: "M110 330L128 292L146 330L158 300L166 330Z", fill: "#B3202E" }),
      );
    case "zoya":
      return el(
        "g",
        null,
        el("rect", { x: -260, y: 150, width: 520, height: 900, fill: "#8D7BC4" }),
        el("path", { d: "M-58 160Q0 250 58 160Z", fill: l.skin }),
        el("path", { d: "M-60 160Q0 256 60 160", fill: "none", stroke: "#6C5AA6", strokeWidth: 10 }),
        Array.from({ length: 24 }, (_, i) =>
          el("circle", {
            key: i,
            cx: -200 + (i % 6) * 80 + (Math.floor(i / 6) % 2) * 40,
            cy: 270 + Math.floor(i / 6) * 60,
            r: 7,
            fill: "#C9BDF0",
          }),
        ),
      );
    case "kavya":
      return el(
        "g",
        null,
        el("rect", { x: -260, y: 150, width: 520, height: 900, fill: "#E2A21F" }),
        el("path", { d: "M-52 128H52Q62 170 58 196Q0 224 -58 196Q-62 170 -52 128Z", fill: "#F0B63A" }),
        el("path", { d: "M-30 140V204M-8 142V210M14 142V210M36 140V204", stroke: "#C78A12", strokeWidth: 4 }),
        el("path", { d: "M-70 172L-46 420L-90 1000H-260V180Z M70 172L46 420L90 1000H260V180Z", fill: "#164E4A" }),
        el("path", {
          d: "M-72 172L-120 300L-88 320L-46 420M72 172L120 300L88 320L46 420",
          fill: "#1D6660",
          stroke: "#0E3936",
          strokeWidth: 5,
          strokeLinejoin: "round",
        }),
      );
  }
};
/** Clothes for people described by options. Folds are shades of black and white, so any colour works. */
const Clothes = ({ outfit, top, l }) => {
  const dark = "rgba(0,0,0,.28)";
  const light = "rgba(255,255,255,.5)";
  const base = (fill) => el("rect", { x: -260, y: 150, width: 520, height: 900, fill });
  const round = [
    el("path", { d: "M-57 160Q0 245 57 160Z", fill: l.skin }),
    el("path", { d: "M-60 160Q0 252 60 160", fill: "none", stroke: dark, strokeWidth: 11 }),
  ];
  const lapels = (fill) => [
    el("path", { d: "M-60 158L0 420L-14 1000H-260V170Z M60 158L0 420L14 1000H260V170Z", fill }),
    el("path", {
      d: "M-60 160L-118 282L-84 304L0 424M60 160L118 282L84 304L0 424",
      fill: "rgba(255,255,255,.1)",
      stroke: dark,
      strokeWidth: 6,
    }),
  ];
  const collar = el("path", {
    d: "M-56 150L-74 196L-28 236L0 196L28 236L74 196L56 150L0 200Z",
    fill: "#fff",
    stroke: "rgba(0,0,0,.18)",
    strokeWidth: 4,
  });
  switch (outfit) {
    case "hoodie":
      return el(
        "g",
        null,
        base(top),
        el("path", { d: "M-96 176Q-118 262 0 292Q118 262 96 176Q60 236 0 238Q-60 236 -96 176Z", fill: dark }),
        round[0],
        el("path", { d: "M-34 270V382M34 270V366", stroke: light, strokeWidth: 9, strokeLinecap: "round" }),
        el("path", { d: "M-112 640L-78 520H78L112 640V720H-112Z", fill: "rgba(0,0,0,.14)" }),
      );
    case "shirt":
      return el(
        "g",
        null,
        base(top),
        el("path", { d: "M0 200V1000", stroke: dark, strokeWidth: 5 }),
        el("path", { d: "M-34 156L0 214L34 156Z", fill: l.skin }),
        el("path", { d: "M-58 150L-78 200L-30 244L0 200L30 244L78 200L58 150L0 210Z", fill: top }),
        el("path", {
          d: "M-58 150L-78 200L-30 244L0 200L30 244L78 200L58 150",
          fill: light,
          fillOpacity: 0.4,
          stroke: dark,
          strokeWidth: 5,
        }),
        [290, 380, 470, 560].map((cy) => el("circle", { cy, cx: 0, r: 7, fill: light })),
      );
    case "suit":
      return el(
        "g",
        null,
        base("#F4F5F7"),
        el("path", { d: "M-16 208H16L10 246L28 430L0 470L-28 430L-10 246Z", fill: theme.accent }),
        collar,
        lapels(top),
      );
    case "coat": // a gentleman of old times: coat, waistcoat and a white neck cloth
      return el(
        "g",
        null,
        base("#EFE6D2"),
        [300, 390, 480, 570].map((cy) => el("circle", { cy, cx: 0, r: 9, fill: "#B08D3C" })),
        el("path", { d: "M-74 160L-104 1000H-260V170Z M74 160L104 1000H260V170Z", fill: top }),
        el("path", { d: "M-74 160L-104 1000M74 160L104 1000", stroke: "#C9A24B", strokeWidth: 9 }),
        el("path", { d: "M-58 146Q0 196 58 146L64 196Q0 236 -64 196Z", fill: "#fff" }),
        el("path", { d: "M-34 200Q0 220 34 200L46 262Q24 300 38 340Q0 366 -38 340Q-24 300 -46 262Z", fill: "#fff" }),
        el("path", { d: "M-14 220L-22 336M14 220L20 336", stroke: "rgba(0,0,0,.18)", strokeWidth: 5 }),
      );
    case "kurta":
      return el(
        "g",
        null,
        base(top),
        el("path", { d: "M-56 152Q0 190 56 152L60 184Q0 226 -60 184Z", fill: top, stroke: dark, strokeWidth: 5 }),
        el("path", { d: "M-20 206H20V470L0 494L-20 470Z", fill: "rgba(255,255,255,.18)", stroke: dark, strokeWidth: 4 }),
        [250, 320, 390].map((cy) => el("circle", { cy, cx: 0, r: 7, fill: "#E9B949" })),
      );
    case "doctor":
      return el(
        "g",
        null,
        base(top),
        el("path", { d: "M-46 158L0 262L46 158Z", fill: l.skin }),
        lapels("#F5F8FA"),
        el("path", {
          d: "M-88 176C-96 330 -60 372 -56 420M88 176C96 300 104 320 104 372",
          fill: "none",
          stroke: "#3A4650",
          strokeWidth: 11,
          strokeLinecap: "round",
        }),
        el("circle", { cx: 104, cy: 392, r: 21, fill: "#C9D3DA", stroke: "#3A4650", strokeWidth: 8 }),
      );
    case "apron":
      return el(
        "g",
        null,
        base("#F1EDE4"),
        round,
        el("path", { d: "M-120 1000V300Q-120 280 -100 280H100Q120 280 120 300V1000Z", fill: top }),
        el("path", { d: "M-104 286L-78 178M104 286L78 178", stroke: top, strokeWidth: 24 }),
        el("path", { d: "M-70 480H70V580Q0 610 -70 580Z", fill: dark }),
      );
    default:
      return el("g", null, base(top), round);
  }
};
const SLEEVE = {
  // colour, trim, how far the sleeve goes (0..1)
  meera: ["#0F7A54", "#E9B949", 0.42],
  arjun: ["#EFE7DA", "#CFC3AF", 0.6],
  gurpreet: ["#F3E9D6", "#DCCDB0", 0.95],
  zoya: ["#8D7BC4", "#6C5AA6", 0.95],
  kavya: ["#164E4A", "#0E3936", 0.9],
};
export const Hand = ({ l, point }) =>
  el(
    "g",
    { strokeLinecap: "round" },
    el(
      "g",
      { stroke: l.shade, strokeWidth: 21 },
      el("path", {
        d: point
          ? "M-19 -20L-27 -64M-6 -20L-4 -36M8 -20L10 -34M20 -16L22 -28"
          : "M-19 -20L-27 -64M-6 -24L-8 -76M8 -24L11 -73M20 -18L28 -56",
      }),
    ),
    el("path", { d: "M-22 14Q-44 4 -50 -22", stroke: l.skin, strokeWidth: 19, fill: "none" }),
    el("rect", { x: -30, y: -34, width: 60, height: 72, rx: 25, fill: l.skin }),
    el(
      "g",
      { stroke: l.skin, strokeWidth: 16.5 },
      el("path", { d: "M-19 -20L-27 -64" }),
      el("path", { d: point ? "M-6 -20L-4 -36" : "M-6 -24L-8 -76" }),
      el("path", { d: point ? "M8 -20L10 -34" : "M8 -24L11 -73" }),
      el("path", { d: point ? "M20 -16L22 -28" : "M20 -18L28 -56" }),
    ),
    el("path", { d: "M-16 12Q-2 0 18 6", stroke: l.shade, strokeWidth: 3.5, fill: "none" }),
  );
const ArmShape = ({ who, arm, l, cloth, sleeve }) => {
  const s = arm.side ?? 1,
    sx = 176 * s,
    sy = 262;
  const [c, trim, f] = sleeve ?? SLEEVE[who];
  const L1 = Math.hypot(arm.ex - sx, arm.ey - sy),
    L2 = Math.hypot(arm.hx - arm.ex, arm.hy - arm.ey),
    cut = f * (L1 + L2);
  const k1 = Math.min(1, cut / L1),
    k2 = Math.max(0, (cut - L1) / L2);
  const e = [sx + (arm.ex - sx) * k1, sy + (arm.ey - sy) * k1],
    w = [arm.ex + (arm.hx - arm.ex) * k2, arm.ey + (arm.hy - arm.ey) * k2];
  const d = `M${sx} ${sy}L${e[0]} ${e[1]}${k2 > 0 ? `L${w[0]} ${w[1]}` : ""}`,
    end = k2 > 0 ? w : e,
    from = k2 > 0 ? [arm.ex, arm.ey] : [sx, sy];
  const a = Math.atan2(end[1] - from[1], end[0] - from[0]),
    nx = -Math.sin(a) * 40,
    ny = Math.cos(a) * 40;
  return el(
    "g",
    { fill: "none", strokeLinejoin: "round", strokeLinecap: "round" },
    el("path", { d: `M${sx} ${sy}L${arm.ex} ${arm.ey}L${arm.hx} ${arm.hy}`, stroke: l.shade, strokeWidth: 62 }),
    el("path", { d: `M${sx} ${sy}L${arm.ex} ${arm.ey}L${arm.hx} ${arm.hy}`, stroke: l.skin, strokeWidth: 54 }),
    el("path", { d, stroke: "#000", strokeOpacity: 0.22, strokeWidth: 92 }),
    el("path", { d, stroke: c, strokeWidth: 84, style: cloth ? `filter:hue-rotate(${cloth}deg)` : void 0 }),
    el("path", { d: `M${end[0] - nx} ${end[1] - ny}L${end[0] + nx} ${end[1] + ny}`, stroke: trim, strokeWidth: 12 }),
    who === "meera" &&
      [0.7, 0.76, 0.82].map((k, i) => {
        const bx = arm.ex + (arm.hx - arm.ex) * k,
          by = arm.ey + (arm.hy - arm.ey) * k,
          b = Math.atan2(arm.hy - arm.ey, arm.hx - arm.ex);
        return el("path", {
          key: i,
          d: `M${bx + Math.sin(b) * 28} ${by - Math.cos(b) * 28}L${bx - Math.sin(b) * 28} ${by + Math.cos(b) * 28}`,
          stroke: i === 1 ? "#C2203A" : "#E9B949",
          strokeWidth: 8,
        });
      }),
    el("g", { transform: `translate(${arm.hx} ${arm.hy}) rotate(${arm.rot}) scale(${s} 1)` }, el(Hand, { l, point: arm.point })),
  );
};
export const SantaHat = ({ sway = 0 }) =>
  el(
    "g",
    { transform: "translate(0 -112)" },
    el("path", {
      d: `M-104 -10C-98 -120 0 -176 ${104 + sway} ${-112}C${140 + sway} -92 ${154 + sway} -52 ${150 + sway} -22C${128 + sway} -60 108 -62 104 -10Z`,
      fill: "#D3222F",
    }),
    el("path", {
      d: `M-70 -40C-40 -100 30 -126 ${90 + sway} -96`,
      stroke: "#F0606A",
      strokeWidth: 8,
      fill: "none",
      strokeLinecap: "round",
      opacity: 0.7,
    }),
    el("path", { d: `M104 -14C108 -60 ${124 + sway} -62 ${150 + sway} -22`, fill: "#A31420" }),
    el("circle", { cx: 152 + sway, cy: -8, r: 25, fill: "#FFFDF8" }),
    el("circle", { cx: 146 + sway, cy: -14, r: 13, fill: "#fff" }),
    el("rect", { x: -120, y: -28, width: 240, height: 50, rx: 25, fill: "#FFFDF8" }),
    el("path", { d: "M-104 12Q0 26 104 12", stroke: "#DAD3C8", strokeWidth: 6, fill: "none", strokeLinecap: "round" }),
  );
const pose = (name, t) => {
  const side = name.endsWith("-left") ? -1 : 1,
    w = Math.sin(t * 9) * 9;
  const [ex, ey, hx, hy, rot, point] = {
    wave: [240, 200, 226, 10, w],
    up: [235, 390, 262, 130, 14 + w],
    chest: [225, 460, 130, 350, -24 + w / 3],
    point: [232, 400, 232, 200, 6, true],
    hold: [215, 480, 110, 440, -50],
  }[name.replace(/-left$/, "")];
  return { side, ex: side * ex, ey, hx: side * hx, hy, rot: side * rot, point };
};
/** The five ready characters by `who`, or anybody: { skin: 1-6, hair, hairColor, woman, outfit, top, beard, glasses }. */
export const Person = ({
  who = "custom",
  skin = 3,
  hair = "short",
  hairColor = "black",
  woman = false,
  outfit = "tee",
  top = theme.accent,
  beard = false,
  glasses = false,
  x,
  y,
  s,
  t,
  smile = 1,
  talk = 0.7,
  gx = 0,
  gy = 0,
  sleep,
  tilt = 0,
  arms = [],
  hat,
  brow = 0,
  id = "",
  glow = 0,
  look,
  cloth = 0,
}) => {
  const custom = !LOOK[who];
  const tone = SKIN[Math.min(5, Math.max(0, Math.round(skin) - 1))];
  const strands = HAIR[hairColor] ?? [hairColor, "rgba(255,255,255,.35)"];
  const own = { skin: tone[0], shade: tone[1], lip: woman ? tone[2] : tone[1], iris: "#3A2114", hair: strands[0], hi: strands[1], woman };
  const style = custom ? { long: "zoya", curly: "kavya", short: "arjun", bun: "bun" }[hair] : who;
  const chin = custom ? beard && "arjun" : who;
  const sleeve = custom
    ? [{ doctor: "#F5F8FA", apron: "#F1EDE4" }[outfit] ?? top, "rgba(0,0,0,.25)", outfit === "tee" ? 0.42 : 0.95]
    : undefined;
  const l = { ...(custom ? own : LOOK[who]), ...look },
    limbs = arms.map((a) => (typeof a === "string" ? pose(a, t) : a)),
    u = `${who}${id || (custom ? `${skin}${hair}${outfit}${Math.round(x)}`.replace(/\W/g, "") : "")}`,
    seed = who.length * 0.7 + who.charCodeAt(1) * 0.13;
  const bt = (t + seed) % 2.3;
  const open = sleep ? 0 : bt < 0.16 ? Math.abs(bt - 0.08) / 0.08 : 1;
  const breathe = Math.sin((t + seed) * (sleep ? 2.2 : 2.8)) * 3;
  const nod = tilt + Math.sin((t + seed) * 2.4) * (sleep ? 0.8 : 1.8);
  const face = l.woman ? FACE_W : FACE;
  return el(
    "g",
    { transform: `translate(${x} ${y + breathe * s}) scale(${s})` },
    el(
      "defs",
      null,
      el("clipPath", { id: `b${u}` }, el("path", { d: BODY })),
      el("clipPath", { id: `f${u}` }, el("path", { d: face })),
      el(
        "radialGradient",
        { id: `c${u}` },
        el("stop", { offset: "0", stopColor: "#E2524E", stopOpacity: 0.42 }),
        el("stop", { offset: "1", stopColor: "#E2524E", stopOpacity: 0 }),
      ),
      el(
        "linearGradient",
        { id: `s${u}`, x1: "0", x2: "1" },
        el("stop", { offset: "0", stopColor: "#000", stopOpacity: 0.26 }),
        el("stop", { offset: "0.35", stopColor: "#000", stopOpacity: 0 }),
        el("stop", { offset: "0.85", stopColor: "#fff", stopOpacity: 0 }),
        el("stop", { offset: "1", stopColor: "#FFE3A8", stopOpacity: 0.28 }),
      ),
      el(
        "linearGradient",
        { id: `g${u}`, x1: "0", y1: "1", x2: "0", y2: "0" },
        el("stop", { offset: "0", stopColor: "#FFE9A8", stopOpacity: 0.75 }),
        el("stop", { offset: "0.7", stopColor: "#FFE9A8", stopOpacity: 0 }),
      ),
    ),
    el(
      "g",
      { transform: `rotate(${nod} 0 140)` },
      style === "bun" ? el("circle", { cy: -196, r: 50, fill: l.hair }) : el(HairBack, { who: style, l }),
    ),
    el("path", { d: "M-46 80V190Q0 236 46 190V80Z", fill: l.shade }),
    el(
      "g",
      { clipPath: `url(#b${u})` },
      el(
        "g",
        { style: cloth ? `filter:hue-rotate(${cloth}deg)` : void 0 },
        custom ? el(Clothes, { outfit, top, l }) : el(Outfit, { who, l: { ...l, skin: "none" } }),
      ),
      !custom &&
        who !== "gurpreet" &&
        who !== "kavya" &&
        el("path", { d: who === "meera" ? "M-66 160Q0 306 66 160Z" : "M-57 160Q0 245 57 160Z", fill: l.skin }),
      el("rect", { x: -240, y: 150, width: 480, height: 860, fill: `url(#s${u})` }),
    ),
    who !== "kavya" && el("path", { d: "M-46 100V168Q0 206 46 168V100Z", fill: l.shade }),
    limbs.map((a, i) => el(ArmShape, { key: i, who, arm: a, l, cloth, sleeve })),
    el(
      "g",
      { transform: `rotate(${nod} 0 140)` },
      who !== "gurpreet" &&
        el(
          "g",
          null,
          el("ellipse", { cx: -101, cy: 16, rx: 17, ry: 27, fill: l.shade }),
          el("ellipse", { cx: 101, cy: 16, rx: 17, ry: 27, fill: l.skin }),
          el("path", { d: "M98 4q10 10 2 24", stroke: l.shade, strokeWidth: 4, fill: "none" }),
        ),
      el("path", { d: face, fill: l.skin }),
      el(
        "g",
        { clipPath: `url(#f${u})` },
        el("path", { d: "M-110 -150H-50C-84 -60 -92 30 -30 140H-110Z", fill: l.shade, opacity: 0.38 }),
        el("path", { d: "M-60 140Q0 96 60 140V160H-60Z", fill: l.shade, opacity: 0.25 }),
        el("circle", { cx: -62, cy: 52, r: 34, fill: `url(#c${u})` }),
        el("circle", { cx: 62, cy: 52, r: 34, fill: `url(#c${u})` }),
        glow > 0 && el("rect", { x: -110, y: -140, width: 220, height: 290, fill: `url(#g${u})`, opacity: glow }),
      ),
      el(Beard, { who: chin, l }),
      el(Mouth, { l, smile, talk: sleep ? 0 : talk, id: `m${u}` }),
      who === "gurpreet" &&
        el("path", {
          d: "M0 62C-22 50 -56 60 -82 90C-50 92 -18 86 0 73C18 86 50 92 82 90C56 60 22 50 0 62Z",
          fill: "#F7F3EE",
          stroke: "#C9C1B7",
          strokeWidth: 3,
        }),
      chin === "arjun" &&
        el("path", { d: "M0 64C-20 56 -40 62 -50 76C-32 78 -14 76 0 71C14 76 32 78 50 76C40 62 20 56 0 64Z", fill: l.hair }),
      el("path", {
        d: "M-7 22Q-15 44 -16 50Q-14 60 0 60Q14 60 16 50",
        fill: "none",
        stroke: l.shade,
        strokeWidth: 5,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      }),
      el("path", { d: "M5 14V42", stroke: "#fff", strokeWidth: 6, opacity: 0.2, strokeLinecap: "round" }),
      el(Eye, { x: -43, l, open, gx, gy, id: `l${u}` }),
      el(Eye, { x: 43, l, open, gx, gy, id: `r${u}` }),
      [-1, 1].map((d) =>
        el("path", {
          key: d,
          transform: `translate(${d * 43} ${-brow * 9}) scale(${d} 1)`,
          d: smile < 0 ? "M-24 -36Q0 -36 28 -24" : "M-26 -28Q0 -44 28 -29",
          fill: "none",
          stroke: who === "gurpreet" ? "#CFC8BF" : l.hair,
          strokeWidth: l.woman ? 8 : 11,
          strokeLinecap: "round",
        }),
      ),
      el(HairFront, { who: style === "bun" ? "zoya" : style, l }),
      who === "meera" &&
        el(
          "g",
          null,
          el("circle", { cy: -52, r: 7.5, fill: "#C2203A" }),
          [-1, 1].map((d) =>
            el(
              "g",
              { key: d, transform: `translate(${d * 102} 48) rotate(${Math.sin(t * 5) * 6})` },
              el("circle", { r: 7, fill: "#E9B949" }),
              el("path", { d: "M-15 24Q0 -4 15 24Z", fill: "#E9B949" }),
              el("path", { d: "M-13 30H13", stroke: "#E9B949", strokeWidth: 6, strokeDasharray: "0.1 8.6", strokeLinecap: "round" }),
            ),
          ),
        ),
      who === "kavya" &&
        el(
          "g",
          { fill: "none" },
          el("circle", { cy: -50, r: 5, fill: "#3A0F14" }),
          el("circle", { cx: 15, cy: 52, r: 3.5, fill: "#FFE08A" }),
          el("circle", { cx: -43, cy: 3, r: 37, stroke: "#B9782A", strokeWidth: 7, fill: "#fff", fillOpacity: 0.1 }),
          el("circle", { cx: 43, cy: 3, r: 37, stroke: "#B9782A", strokeWidth: 7, fill: "#fff", fillOpacity: 0.1 }),
          el("path", { d: "M-8 -2Q0 -9 8 -2M-79 -4L-98 -8M79 -4L98 -8", stroke: "#B9782A", strokeWidth: 6 }),
          el("path", { d: "M54 -18L64 -8", stroke: "#fff", strokeWidth: 5, opacity: 0.7, strokeLinecap: "round" }),
          [-104, 104].map((q) => el("circle", { key: q, cx: q, cy: 66, r: 19, stroke: "#E9B949", strokeWidth: 6 })),
        ),
      who === "gurpreet" &&
        el(
          "g",
          { fill: "none", stroke: "#2A2A30", strokeWidth: 6 },
          el("rect", { x: -78, y: -24, width: 68, height: 52, rx: 20, fill: "#fff", fillOpacity: 0.1 }),
          el("rect", { x: 10, y: -24, width: 68, height: 52, rx: 20, fill: "#fff", fillOpacity: 0.1 }),
          el("path", { d: "M-10 -4Q0 -10 10 -4" }),
        ),
      custom &&
        glasses &&
        el(
          "g",
          { fill: "#fff", fillOpacity: 0.12, stroke: "#26262C", strokeWidth: 6 },
          el("rect", { x: -78, y: -26, width: 68, height: 54, rx: 20 }),
          el("rect", { x: 10, y: -26, width: 68, height: 54, rx: 20 }),
          el("path", { d: "M-10 -4Q0 -10 10 -4", fill: "none" }),
        ),
      hat && el(SantaHat, { sway: Math.sin(t * 4 + seed) * 8 }),
    ),
    who === "meera" && // braid with jasmine over the shoulder
      el(
        "g",
        null,
        Array.from({ length: 8 }, (_, i) => {
          const by = 150 + i * 36,
            bx = 104 + Math.sin(i * 0.5) * 16 + Math.sin(t * 2 + i * 0.4) * 2;
          return el(
            "g",
            { key: i },
            el("ellipse", { cx: bx - 9, cy: by, rx: 20, ry: 25, fill: l.hair, transform: `rotate(-28 ${bx - 9} ${by})` }),
            el("ellipse", { cx: bx + 9, cy: by + 8, rx: 20, ry: 25, fill: l.hair, transform: `rotate(28 ${bx + 9} ${by + 8})` }),
            el("path", { d: `M${bx - 16} ${by - 6}q8 10 14 14`, stroke: l.hi, strokeWidth: 4, fill: "none", strokeLinecap: "round" }),
            i % 2 === 0 && el(Flower, { x: bx + 2, y: by + 4, r: 13, c: "#FFFDF6", c2: "#FFF3CF" }),
          );
        }),
        el("circle", { cx: 100, cy: 442, r: 13, fill: "#E9B949" }),
      ),
  );
};
