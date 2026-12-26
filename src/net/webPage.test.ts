import { it } from "node:test";
import assert from "node:assert/strict";
import { htmlToMarkdown } from "./webPage.js";

const base = new URL("https://example.com/docs/");

it("turns a page into Markdown", () => {
  const md = htmlToMarkdown(
    `<!doctype html><html><head><title>x</title><style>p{}</style></head><body>
     <h1>Install &amp; run</h1><script>if (a < b) alert("no")</script>
     <p>See <a href="../api?a=1&amp;b=2">the <b>API</b></a> or <a href="javascript:x()">this</a>.</p>
     <ul><li>one</li><li>two</li></ul><pre><code>if (a &lt; b) {
  go();
}</code></pre><!-- hidden <p>text</p> --></body></html>`,
    base,
  );
  assert.match(md, /^# Install & run$/m);
  assert.match(md, /See \[the API\]\(https:\/\/example\.com\/api\?a=1&b=2\) or this\./);
  assert.match(md, /^- one\n- two$/m);
  assert.match(md, /```\nif \(a < b\) \{\n {2}go\(\);\n\}\n```/);
  assert.doesNotMatch(md, /alert|hidden|p\{\}/);
});

it("stays fast on hostile markup", () => {
  const started = process.cpuUsage(); // not wall time, which depends on what else runs
  for (const piece of [
    "<",
    "<a href=",
    "<!--",
    "<script>",
    "<p",
    "&",
    "<a href='",
    "<head>",
    "<pre>\t",
    "< ",
    "<svg>",
  ]) {
    htmlToMarkdown(piece.repeat(300_000), base);
  }
  const ms = process.cpuUsage(started).user / 1000;
  assert.ok(ms < 10_000, `${ms} ms`);
});
