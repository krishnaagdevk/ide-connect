import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clearLiteralSecrets,
  compactOutput,
  redactSecrets,
  registerLiteralSecret,
} from "./outputRedaction.js";

describe("outputRedaction", () => {
  it("drops colours, overwritten progress and long runs, and keeps everything else", () => {
    assert.equal(
      compactOutput("\u001b[31mFAIL\u001b[0m a\r\n10%\r50%\r100%\r\nend"),
      "FAIL a\n100%\nend",
    );
    const code = "}\n}\n}\n\n\n\n\n\n  x";
    assert.equal(compactOutput(code), code);
    assert.equal(
      compactOutput("a\nw\nw\nw\nw\nw\nb\nz\nz\nz\nz"),
      "a\nw\n… [the line above 4 more times]\nb\nz\n… [the line above 3 more times]",
    );
  });

  it("redacts modern secret formats and leaves normal code intact", () => {
    const samples = [
      ["sk", "ant", "api03", "abcdefghijklmnopqrstuvwxyz123456"].join("-"),
      ["sk", "proj", "abcdefghijklmnopqrstuvwxyz123456"].join("-"),
      "AIza" + "SyDaGmWKa4JsXZ-HjGw7ISLn_3namBGt5xA",
      "github_" + "pat_11AAAAAA00000000000000_aaaaaaaaaaaaaaaaaaaaaaaaaa",
      "sk_" + "live_51N" + "0".repeat(22),
      "local_" + "abcdefghijklmnopqrstuvwxyz1234",
      "STRIPE_KEY=" + "sk_" + "test_1234567890abcdef1234",
      "postgres://admin:supersecret@db.example.com:5432/app",
    ];

    for (const s of samples) {
      const out = redactSecrets(s);
      assert.match(out, /\[REDACTED/, `Did not redact: ${s}`);
    }

    const code = "const apiKey: string = process.env.STRIPE_KEY ?? '';";
    assert.equal(redactSecrets(code), code);
  });

  it("redacts registered literal secrets", () => {
    clearLiteralSecrets();
    registerLiteralSecret("my_live_ideconnect_secret_value_123");
    const out = redactSecrets("token is my_live_ideconnect_secret_value_123 here");
    assert.equal(out, "token is [REDACTED] here");
    clearLiteralSecrets();
  });
});
