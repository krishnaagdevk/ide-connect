import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { checkPublicUrl, downloadPublic, isPublicAddress } from "./publicDownload.js";

describe("public downloads", () => {
  it("tells public addresses from private ones", () => {
    for (const a of ["8.8.8.8", "151.101.1.1", "2606:4700::1111", "64:ff9b::251b:e349"]) {
      assert.equal(isPublicAddress(a), true, a);
    }
    for (const a of [
      ...["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1"],
      ...["0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fd00::1"],
      ...[
        "::ffff:127.0.0.1",
        "64:ff9b::7f00:1",
        "64:ff9b::192.168.1.1",
        "64:ff9b::1",
        "64:ff9b:1::808:808",
        "2002:7f00:1::",
        "localhost",
      ],
    ]) {
      assert.equal(isPublicAddress(a), false, a);
    }
  });

  it("refuses private targets however they are written", async () => {
    for (const url of [
      ...["http://127.0.0.1/a", "http://2130706433/a", "http://0x7f.1/a", "http://[::1]/a"],
      ...["http://[::ffff:127.0.0.1]/a", "https://169.254.169.254/latest", "file:///c:/a"],
      ...["https://example.com:8443/a", "https://user:pw@example.com/a", "ftp://example.com/a"],
    ]) {
      assert.throws(() => checkPublicUrl(url), /INVALID|public|plain/, url);
    }
    // A name is judged by the address it resolves to
    const file = path.join(os.tmpdir(), `ideconnect-never-${process.pid}`);
    await assert.rejects(
      downloadPublic("http://localhost/a", file, {
        maxBytes: 10,
        signal: AbortSignal.timeout(5_000),
      }),
      /not a public internet address/,
    );
    assert.equal(existsSync(file), false);
  });
});
