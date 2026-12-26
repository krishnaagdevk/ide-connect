// Downloads a file from the public internet. Chats choose the URL, so private, loopback and
// link-local addresses (routers, local services, cloud metadata) are refused on every hop.
import * as dns from "node:dns";
import { createWriteStream } from "node:fs";
import * as http from "node:http";
import * as https from "node:https";
import * as net from "node:net";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { IDEConnectError } from "../core/errors.js";

const privateV4 = new net.BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  privateV4.addSubnet(address, bits, "ipv4");
}
const publicV6 = new net.BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
/** Ranges that wrap an IPv4 address, plus documentation. */
const wrappedV6 = new net.BlockList();
wrappedV6.addSubnet("2001::", 32, "ipv6");
wrappedV6.addSubnet("2002::", 16, "ipv6");
wrappedV6.addSubnet("2001:db8::", 32, "ipv6");

export function isPublicAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    return !privateV4.check(address, "ipv4");
  }
  if (!net.isIPv6(address) || address.includes("%")) {
    return false;
  }
  // NAT64: IPv6-only networks reach IPv4 sites through this prefix, so judge the IPv4 address inside
  const nat64 = /^\[64:ff9b::(?:([0-9a-f]+):)?([0-9a-f]+)\]$/.exec(
    new URL(`http://[${address}]`).hostname,
  );
  if (nat64) {
    const [high, low] = [parseInt(nat64[1] ?? "0", 16), parseInt(nat64[2], 16)];
    return isPublicAddress([high >> 8, high & 255, low >> 8, low & 255].join("."));
  }
  return publicV6.check(address, "ipv6") && !wrappedV6.check(address, "ipv6");
}

function refuse(message: string): IDEConnectError {
  return new IDEConnectError("INVALID_ARGUMENT", message);
}

export function checkPublicUrl(raw: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    throw refuse("Invalid URL.");
  }
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password) {
    throw refuse("Use a plain http or https URL without a port or login.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isPublicAddress(host)) {
    throw refuse("Only public internet addresses are allowed.");
  }
  return url;
}

/** Checks the address that is really connected to, so a name cannot change between check and use. */
const publicLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, found) => {
    if (!err && (found.length === 0 || !found.every((a) => isPublicAddress(a.address)))) {
      err = refuse(`${hostname} is not a public internet address.`);
    }
    if (err) {
      callback(err, "", 4);
    } else if (options.all) {
      callback(null, found);
    } else {
      callback(null, found[0].address, found[0].family);
    }
  });
};

function get(url: URL, signal: AbortSignal): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    lib
      .get(
        url,
        { lookup: publicLookup, signal, headers: { "User-Agent": "Mozilla/5.0 (compatible)" } },
        resolve,
      )
      .on("error", reject);
  });
}

/** Opens the URL, following up to five redirects and checking every hop. */
async function openPublic(
  raw: string,
  signal: AbortSignal,
): Promise<{ res: http.IncomingMessage; url: URL }> {
  let url = checkPublicUrl(raw);
  for (let hop = 0; hop <= 5; hop++) {
    const res = await get(url, signal);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.destroy();
      url = checkPublicUrl(res.headers.location, url);
      continue;
    }
    if (status !== 200) {
      res.destroy();
      throw refuse(`Download failed: ${url.hostname} answered HTTP ${status}.`);
    }
    return { res, url };
  }
  throw refuse("Too many redirects.");
}

/** Reads a page or text file. Longer ones are cut at `maxBytes`. */
export async function fetchPublicText(
  raw: string,
  options: { maxBytes: number; signal: AbortSignal },
): Promise<{ url: URL; contentType: string; text: string; cut: boolean }> {
  const { res, url } = await openPublic(raw, options.signal);
  const contentType = (res.headers["content-type"] ?? "").toLowerCase();
  if (
    contentType &&
    !/^(text\/|application\/([\w.+-]*(json|xml|yaml|javascript)))/.test(contentType)
  ) {
    res.destroy();
    throw refuse(`${url.href} is ${contentType}, not a page or text file.`);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of res as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    size += chunk.length;
    if (size >= options.maxBytes) {
      break; // leaving the loop closes the connection
    }
  }
  const body = Buffer.concat(chunks).subarray(0, options.maxBytes);
  let decoder = new TextDecoder();
  try {
    decoder = new TextDecoder(/charset=["']?([\w-]+)/.exec(contentType)?.[1] ?? "utf-8");
  } catch {
    // an encoding Node does not know: read it as UTF-8
  }
  return { url, contentType, text: decoder.decode(body), cut: size > options.maxBytes };
}

/** Saves the URL to `file`, which must not exist yet. The caller removes it on failure. */
export async function downloadPublic(
  raw: string,
  file: string,
  options: { maxBytes: number; signal: AbortSignal },
): Promise<void> {
  const { res } = await openPublic(raw, options.signal);
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      const over = size > options.maxBytes;
      done(
        over ? refuse(`Larger than the ${options.maxBytes / 1024 ** 2} MB limit.`) : null,
        chunk,
      );
    },
  });
  await pipeline(res, limit, createWriteStream(file, { flags: "wx" }), { signal: options.signal });
}
