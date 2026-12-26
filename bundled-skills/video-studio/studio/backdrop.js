// Backgrounds for any topic and any shape of picture. Returns SVG text.
import { rep, rnd, theme } from "./svg.js";

let nextId = 0;
export const resetBackdrop = () => (nextId = 0);

const PLACES = {
  gradient: ["#1B1F4B", "#5B2A86"],
  dots: ["#12142B", "#2B2F6B"],
  grid: ["#0B0D17", "#1C2140"],
  waves: ["#0B3B5A", "#1583A5"],
  blobs: ["#2A1052", "#7A2E8E"],
  burst: ["#C2410C", "#F59E0B"],
  city: ["#1B1F4B", "#E0735A"],
  nature: ["#6EC3F4", "#DDF3E4"],
  room: ["#F0D9BE", "#E3BE98"],
  office: ["#D8E3F0", "#B9CBE0"],
  stage: ["#14081F", "#3A1457"],
  space: ["#05060F", "#1B1546"],
  night: ["#0A1030", "#2C3E78"],
  village: ["#FFD89B", "#FFF1D6"],
  sea: ["#8FD3F4", "#E8F7FF"],
  desert: ["#FBC58B", "#FFE9C7"],
  classroom: ["#F3E7D3", "#E2CFAE"],
};

/**
 * Backdrop("city", { t, colors: ["#top", "#bottom"], floor }): patterns gradient, dots, grid, waves, blobs, burst;
 * places city, nature, room, office, stage, space, night, village, sea, desert, classroom. `floor` (0 to 1) is where the ground begins.
 */
export function Backdrop(kind = "gradient", { t = 0, colors, w = theme.w, h = theme.h, floor = 0.72 } = {}) {
  if (!PLACES[kind]) throw new Error(`No backdrop "${kind}". There are: ${Object.keys(PLACES).join(", ")}`);
  const [a, b] = colors ?? PLACES[kind];
  const id = `back${nextId++}`;
  const u = Math.min(w, h) / 1080;
  const ground = h * floor;
  const white = (o) => `fill="#fff" opacity="${o}"`;
  const circle = (x, y, r, rest) => `<circle cx="${x}" cy="${y}" r="${r}" ${rest}/>`;
  const rect = (x, y, rw, rh, rest) => `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" ${rest}/>`;
  const wave = (y, high, speed, rest) => {
    const points = Array.from({ length: 25 }, (_, i) => `${(i / 24) * w} ${y + Math.sin(i * 0.55 + t * speed) * high}`);
    return `<path d="M${points.join("L")}V${h}H0Z" ${rest}/>`;
  };
  const [px, py] = h > w ? [w * 0.14, h * 0.88] : [w * 0.9, h * 0.8]; // the planet stays clear of titles and captions
  const draw = {
    gradient: () => "",
    dots: () =>
      rep(Math.ceil(w / (90 * u)) * Math.ceil(h / (90 * u)), (i) => {
        const across = Math.ceil(w / (90 * u));
        const [c, r] = [i % across, Math.floor(i / across)];
        return circle((c + 0.5) * 90 * u, (r + 0.5) * 90 * u, (5 + 3 * Math.sin(t * 2 + c * 0.5 + r * 0.4)) * u, white(0.16));
      }),
    grid: () => {
      const step = 120 * u;
      const slide = (t * 30 * u) % step;
      return (
        `<g stroke="#fff" stroke-width="${2 * u}" opacity=".13">${rep(Math.ceil(w / step) + 1, (i) => `<path d="M${i * step} 0V${h}"/>`)}${rep(Math.ceil(h / step) + 1, (i) => `<path d="M0 ${i * step + slide - step}H${w}"/>`)}</g>` +
        circle(w / 2, h * 0.45, Math.max(w, h) * 0.45, `fill="url(#${id}g)"`)
      );
    },
    waves: () => rep(4, (i) => wave(h * (0.5 + i * 0.13), (34 + i * 10) * u, 1.1 + i * 0.25, white(0.09))),
    blobs: () =>
      rep(6, (i) =>
        circle(
          w * rnd(i) + Math.sin(t * 0.7 + i) * 70 * u,
          h * rnd(i + 20) + Math.cos(t * 0.6 + i * 2) * 70 * u,
          (190 + 170 * rnd(i + 40)) * u,
          white(0.07),
        ),
      ),
    burst: () =>
      `<g transform="translate(${w / 2} ${h * 0.45}) rotate(${t * 6})">${rep(12, (i) => `<path transform="rotate(${i * 30})" d="M0 0L${-w * 0.35} ${-w - h}H${w * 0.35}Z" ${white(i % 2 ? 0 : 0.11)}/>`)}</g>`,
    city: () =>
      circle(w * 0.76, h * 0.2, 90 * u, white(0.85)) +
      [0, 1]
        .map((layer) =>
          rep(Math.ceil(w / (150 * u)) + 1, (i) => {
            const n = i + layer * 50;
            const [bw, bh] = [(120 + 70 * rnd(n)) * u, h * (0.16 + 0.26 * rnd(n + 9)) * (layer ? 0.72 : 1)];
            const x = i * 150 * u - 40 * u;
            const windows = rep(Math.floor(bh / (62 * u)) * 3, (k) =>
              rnd(n * 31 + k) > 0.45
                ? rect(
                    x + (20 + (k % 3) * 34) * u,
                    ground - bh + (24 + Math.floor(k / 3) * 58) * u,
                    20 * u,
                    30 * u,
                    `fill="#FFD98A" opacity="${0.55 + 0.3 * Math.sin(t * 1.5 + k + n)}"`,
                  )
                : "",
            );
            return rect(x, ground - bh, bw, bh + 4, `fill="${layer ? "#10132E" : "#2A2E5E"}"`) + windows;
          }),
        )
        .join("") +
      rect(0, ground, w, h - ground, 'fill="#0B0D1F"') +
      rep(Math.ceil(w / (220 * u)) + 1, (i) =>
        rect(
          ((((i * 220 * u - t * 160 * u) % (w + 220 * u)) + w + 220 * u) % (w + 220 * u)) - 110 * u,
          ground + (h - ground) * 0.45,
          110 * u,
          12 * u,
          white(0.35),
        ),
      ),
    nature: () =>
      circle(w * 0.78, h * 0.16, 105 * u, 'fill="#FFE07A"') +
      rep(4, (i) => {
        const x = ((w * (i * 0.33) + t * (18 + i * 6) * u) % (w + 400 * u)) - 200 * u;
        const y = h * (0.1 + 0.09 * (i % 3));
        return circle(x, y, 58 * u, white(0.9)) + circle(x + 66 * u, y - 22 * u, 74 * u, white(0.9)) + circle(x + 142 * u, y, 55 * u, white(0.9));
      }) +
      `<path d="M0 ${ground - h * 0.1}Q${w * 0.25} ${ground - h * 0.24} ${w * 0.55} ${ground - h * 0.08}T${w} ${ground - h * 0.14}V${h}H0Z" fill="#7CC68D"/><path d="M0 ${ground}Q${w * 0.4} ${ground - h * 0.09} ${w} ${ground + h * 0.02}V${h}H0Z" fill="#46A15F"/>` +
      rep(7, (i) => {
        const [x, y, s] = [w * ((i + 0.2 + 0.5 * rnd(i)) / 7), ground + h * 0.01, (0.8 + 0.5 * rnd(i + 5)) * u];
        return `<g transform="translate(${x} ${y}) scale(${s}) rotate(${Math.sin(t * 1.4 + i) * 1.6})"><rect x="-13" y="-90" width="26" height="100" fill="#7A4B2A"/><circle cy="-150" r="80" fill="#2F8A4C"/><circle cx="-46" cy="-110" r="54" fill="#37995A"/><circle cx="46" cy="-116" r="56" fill="#287A42"/></g>`;
      }),
    room: () =>
      rect(w * 0.08, h * 0.2, w * 0.36, h * 0.26, 'rx="14" fill="#fff"') +
      rect(w * 0.095, h * 0.208, w * 0.33, h * 0.244, 'fill="#9FD6F2"') +
      circle(w * 0.33, h * 0.27, 44 * u, 'fill="#FFE07A"') +
      rect(w * 0.255, h * 0.2, 12 * u, h * 0.26, 'fill="#fff"') +
      rect(w * 0.6, h * 0.24, w * 0.28, h * 0.12, 'rx="10" fill="#8A5A3A"') +
      rect(w * 0.62, h * 0.252, w * 0.24, h * 0.096, `fill="${theme.accent}" opacity=".75"`) +
      rect(0, ground, w, h - ground, 'fill="#B07A4E"') +
      rect(0, ground, w, 22 * u, 'fill="#8A5A3A"') +
      `<g transform="translate(${w * 0.9} ${ground + 40 * u}) scale(${u * 1.5})"><path d="M-42 -80H42L30 0H-30Z" fill="#D8573A"/>${rep(5, (i) => `<path transform="translate(0 -78) rotate(${-50 + i * 25 + Math.sin(t * 1.3 + i) * 2})" d="M0 0Q-34 -90 0 -170Q34 -90 0 0Z" fill="${i % 2 ? "#2F8A4C" : "#46A15F"}"/>`)}</g>`,
    office: () =>
      rep(
        3,
        (i) =>
          rect(w * (0.05 + i * 0.32), h * 0.12, w * 0.27, h * 0.34, 'rx="8" fill="#F4F8FC"') +
          rect(w * (0.06 + i * 0.32), h * 0.128, w * 0.25, h * 0.324, 'fill="#A9CDEB"') +
          rep(4, (k) =>
            rect(
              w * (0.075 + i * 0.32 + k * 0.058),
              h * (0.34 - 0.11 * rnd(i * 4 + k)),
              w * 0.045,
              h * (0.112 + 0.11 * rnd(i * 4 + k)),
              'fill="#7FA6CB"',
            ),
          ),
      ) +
      rect(0, ground, w, h - ground, 'fill="#8794A8"') +
      rect(0, ground, w, 16 * u, 'fill="#6B7890"') +
      rep(2, (i) => rect(w * (0.25 + i * 0.5) - 90 * u, 0, 180 * u, 26 * u, 'rx="12" fill="#FFF3C9"')),
    stage: () =>
      [0.18, 0.5, 0.82]
        .map(
          (x, i) =>
            `<path transform="rotate(${Math.sin(t * 1.2 + i * 2) * 9} ${w * x} 0)" d="M${w * x} -20L${w * x - 230 * u} ${ground + 60 * u}H${w * x + 230 * u}Z" fill="${i === 1 ? theme.bright : theme.accent}" opacity=".28"/>`,
        )
        .join("") +
      rect(0, ground, w, h - ground, 'fill="#0D0514"') +
      `<ellipse cx="${w / 2}" cy="${ground + 60 * u}" rx="${w * 0.42}" ry="${46 * u}" ${white(0.13)}/>`,
    night: () =>
      rep(60, (i) =>
        circle(w * rnd(i), ground * 0.8 * rnd(i + 200), (2 + 3 * rnd(i + 400)) * u, white(0.3 + 0.6 * Math.abs(Math.sin(t * 1.4 + i)))),
      ) +
      circle(w * 0.78, h * 0.17, 180 * u, white(0.08)) +
      circle(w * 0.78, h * 0.17, 100 * u, 'fill="#FDF3C8"') +
      circle(w * 0.78 - 30 * u, h * 0.17 - 20 * u, 18 * u, 'fill="#E6D79B"') +
      circle(w * 0.78 + 34 * u, h * 0.17 + 30 * u, 26 * u, 'fill="#E6D79B"') +
      `<path d="M0 ${ground - h * 0.08}Q${w * 0.25} ${ground - h * 0.2} ${w * 0.55} ${ground - h * 0.06}T${w} ${ground - h * 0.12}V${h}H0Z" fill="#1C2B55"/><path d="M0 ${ground}Q${w * 0.4} ${ground - h * 0.07} ${w} ${ground + h * 0.02}V${h}H0Z" fill="#131D3E"/>`,
    village: () =>
      circle(w * 0.24, h * 0.17, 100 * u, 'fill="#FFB84D"') +
      `<path d="M0 ${ground - h * 0.07}Q${w * 0.3} ${ground - h * 0.16} ${w * 0.6} ${ground - h * 0.06}T${w} ${ground - h * 0.1}V${h}H0Z" fill="#D9C27A"/>` +
      rep(3, (i) => {
        const [x, s] = [w * (0.14 + i * 0.36), (1.15 + 0.35 * rnd(i + 3)) * u];
        return `<g transform="translate(${x} ${ground + 6}) scale(${s})"><rect x="-90" y="-130" width="180" height="135" fill="#C98B5B"/><rect x="-24" y="-84" width="48" height="89" fill="#6B3F22"/><rect x="44" y="-92" width="30" height="34" fill="#6B3F22"/><path d="M-124 -120L0 -226L124 -120Z" fill="#9A6B35"/><path d="M-90 -126L0 -204M-40 -126L0 -204M10 -126L0 -204M60 -126L0 -204" stroke="#7D5427" stroke-width="6"/></g>`;
      }) +
      rect(0, ground, w, h - ground, 'fill="#B9A24E"') +
      rep(Math.ceil(w / (46 * u)) * 3, (i) => {
        const across = Math.ceil(w / (46 * u));
        const [x, y] = [((i % across) + rnd(i)) * 46 * u, ground + (0.2 + Math.floor(i / across) * 0.28) * (h - ground)];
        return `<path d="M${x} ${y}q${Math.sin(t * 1.6 + i) * 8 * u} ${-24 * u} ${Math.sin(t * 1.6 + i) * 14 * u} ${-46 * u}" stroke="#7F8F3A" stroke-width="${7 * u}" stroke-linecap="round" fill="none"/>`;
      }),
    sea: () =>
      circle(w * 0.75, h * 0.16, 95 * u, 'fill="#FFE07A"') +
      rect(0, ground - h * 0.1, w, h, 'fill="#2F9BD0"') +
      rep(3, (i) => wave(ground - h * (0.07 - i * 0.05), (16 + i * 8) * u, 1.3 + i * 0.3, `fill="${["#2A8DC2", "#237FB3", "#1C6E9F"][i]}"`)) +
      `<g transform="translate(${w * 0.3 + Math.sin(t * 0.5) * 40 * u} ${ground - h * 0.075 + Math.sin(t * 1.3) * 8 * u}) rotate(${Math.sin(t * 1.3) * 3}) scale(${u * 1.3})"><path d="M-90 0H90L62 44H-62Z" fill="#8A4B2A"/><path d="M0 -8V-170" stroke="#5B3420" stroke-width="9"/><path d="M8 -166Q100 -90 84 -14H8Z" fill="#fff"/><path d="M-8 -140Q-70 -80 -62 -14H-8Z" fill="${theme.accent}"/></g>`,
    desert: () =>
      circle(w * 0.72, h * 0.18, 110 * u, 'fill="#FFF3C9"') +
      `<path d="M${w * 0.1} ${ground}L${w * 0.32} ${ground - h * 0.17}L${w * 0.54} ${ground}Z" fill="#D9974F"/><path d="M${w * 0.32} ${ground - h * 0.17}L${w * 0.54} ${ground}H${w * 0.38}Z" fill="#B97A3B"/><path d="M0 ${ground - h * 0.02}Q${w * 0.3} ${ground - h * 0.1} ${w * 0.62} ${ground}T${w} ${ground - h * 0.05}V${h}H0Z" fill="#E8AE66"/><path d="M0 ${ground + h * 0.06}Q${w * 0.45} ${ground - h * 0.03} ${w} ${ground + h * 0.08}V${h}H0Z" fill="#D9974F"/>`,
    classroom: () =>
      rect(w * 0.08, h * 0.13, w * 0.84, h * 0.36, 'rx="16" fill="#8A5A3A"') +
      rect(w * 0.1, h * 0.142, w * 0.8, h * 0.336, 'fill="#1F4D3D"') +
      rect(w * 0.4, h * 0.478, w * 0.2, 14 * u, 'fill="#D8B98C"') +
      rect(0, ground, w, h - ground, 'fill="#C08A5A"') +
      rect(0, ground, w, 18 * u, 'fill="#8A5A3A"'),
    space: () =>
      rep(90, (i) => circle(w * rnd(i), h * rnd(i + 200), (2 + 4 * rnd(i + 400)) * u, white(0.35 + 0.5 * Math.abs(Math.sin(t * 1.5 + i))))) +
      circle(px, py, 150 * u, `fill="${theme.accent}"`) +
      `<ellipse cx="${px}" cy="${py}" rx="${250 * u}" ry="${44 * u}" fill="none" stroke="${theme.bright}" stroke-width="${14 * u}" opacity=".8" transform="rotate(-18 ${px} ${py})"/>`,
  }[kind];
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><radialGradient id="${id}g"><stop offset="0" stop-color="${theme.accent}" stop-opacity=".45"/><stop offset="1" stop-color="${theme.accent}" stop-opacity="0"/></radialGradient></defs>${rect(0, 0, w, h, `fill="url(#${id})"`)}${draw()}`;
}
