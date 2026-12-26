// Turns a web page into Markdown a chat can read.
const SKIPPED = new Set(["script", "style", "svg", "noscript", "template", "iframe", "title"]);
const BLOCKS =
  /^(p|div|section|article|main|header|footer|nav|aside|table|tr|ul|ol|dl|dt|dd|blockquote|form|figure|figcaption|hr)$/;
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  copy: "©",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi,
    (all, dec, hex, name) => {
      if (name) {
        return ENTITIES[String(name).toLowerCase()] ?? all;
      }
      const code = dec ? Number(dec) : parseInt(String(hex), 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    },
  );
}

/**
 * One pass with indexOf, so a hostile page cannot make it slow.
 * ponytail: headings, links, lists, table cells and code only; use an HTML parser if pages read badly.
 */
export function htmlToMarkdown(html: string, base: URL): string {
  const lower = html.toLowerCase();
  let out = "";
  let pre = false;
  let link: { href: string; from: number } | undefined;
  let at = 0;
  let close = html.indexOf(">");
  const addText = (raw: string) => {
    const text = decodeEntities(raw);
    out += pre ? text : text.replace(/\s+/g, " ");
  };
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) {
      addText(html.slice(at));
      break;
    }
    addText(html.slice(at, open));
    if (html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4);
      at = end < 0 ? html.length : end + 3;
      continue;
    }
    if (close >= 0 && close < open) {
      close = html.indexOf(">", open); // searched once per ">", not once per "<"
    }
    const tag = /^<(\/?)([a-z][a-z0-9]*)/.exec(lower.slice(open, open + 24));
    if (!tag || close < 0) {
      if (html[open + 1] === "!" && close >= 0) {
        at = close + 1;
      } else {
        out += "<";
        at = open + 1;
      }
      continue;
    }
    at = close + 1;
    const [, ending, name] = tag;
    if (SKIPPED.has(name)) {
      if (!ending && html[close - 1] !== "/") {
        const end = lower.indexOf(`</${name}`, at);
        const past = end < 0 ? -1 : html.indexOf(">", end);
        at = past >= 0 ? past + 1 : html.length; // unclosed: it swallows the page in browsers too
      }
    } else if (name === "pre") {
      pre = !ending;
      out += ending ? "\n```\n\n" : "\n\n```\n";
    } else if (name === "code" && !pre) {
      out += "`";
    } else if (/^h[1-6]$/.test(name)) {
      out += ending ? "\n\n" : `\n\n${"#".repeat(Number(name[1]))} `;
    } else if (name === "li") {
      out += ending ? "" : "\n- ";
    } else if (name === "br") {
      out += "\n";
    } else if (name === "td" || name === "th") {
      out += ending ? " | " : "";
    } else if (name === "a") {
      if (link && ending) {
        const label = out.slice(link.from).trim();
        out = label ? `${out.slice(0, link.from)}[${label}](${link.href})` : out;
      }
      link = undefined;
      const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(
        ending ? "" : html.slice(open, Math.min(close, open + 4000)),
      );
      const target = decodeEntities(href?.[1] ?? href?.[2] ?? href?.[3] ?? "").trim();
      if (target && !target.startsWith("#") && URL.canParse(target, base.href)) {
        const url = new URL(target, base);
        link = /^https?:$/.test(url.protocol) ? { href: url.href, from: out.length } : undefined;
      }
    } else if (BLOCKS.test(name)) {
      out += name === "tr" ? "\n" : "\n\n";
    }
  }
  return out
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
