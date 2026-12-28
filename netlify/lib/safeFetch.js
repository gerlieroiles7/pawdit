import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { checkUrl } from "./safeUrl.js";

const TIMEOUT_MS = 8000;
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_REDIRECTS = 5;
const USER_AGENT = "PawditBot/1.0 (+https://pawdit.netlify.app)";

// One request to an address we already checked. No redirects here.
export function requestOnce(url, address, family, method = "GET") {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const started = performance.now();

    const req = lib.request(url, {
      method,
      agent: false, // fresh connection every time
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        "accept-encoding": "gzip, deflate, br",
      },
      // Connect to the IP we checked, so DNS can't be switched in between
      lookup: (host, opts, cb) => {
        if (opts && opts.all) cb(null, [{ address, family }]);
        else cb(null, address, family);
      },
      servername: url.hostname,
      rejectUnauthorized: false, // we report bad certificates instead of failing
    });

    const timer = setTimeout(() => req.destroy(new Error("The website took too long to respond.")), TIMEOUT_MS);

    req.on("response", (res) => {
      const ttfb = Math.round(performance.now() - started);

      let cert = null;
      if (url.protocol === "https:") {
        const c = res.socket.getPeerCertificate();
        cert = {
          valid: res.socket.authorized,
          error: res.socket.authorizationError || null,
          issuer: c?.issuer?.O || c?.issuer?.CN || null,
          validFrom: c?.valid_from || null,
          validTo: c?.valid_to || null,
        };
      }

      const encoding = (res.headers["content-encoding"] || "").toLowerCase();
      let stream = res;
      if (encoding === "gzip") stream = res.pipe(zlib.createGunzip());
      else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
      else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());

      const chunks = [];
      let size = 0;
      let truncated = false;

      stream.on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          truncated = true;
          res.destroy();
          stream.emit("end");
          return;
        }
        chunks.push(chunk);
      });

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString("utf8"),
          truncated,
          ttfb,
          cert,
        });
      };
      stream.on("end", finish);
      stream.on("error", finish); // a broken body still gives us the headers
    });

    req.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    req.end();
  });
}

// Fetch a URL safely, following up to 5 redirects and checking each one.
export async function safeFetch(input, { method = "GET" } = {}) {
  let { url, address, family } = await checkUrl(input);
  const chain = [];

  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const res = await requestOnce(url, address, family, method);
    chain.push({ url: url.href, status: res.status });

    const isRedirect = [301, 302, 303, 307, 308].includes(res.status);
    if (isRedirect && res.headers.location) {
      if (i === MAX_REDIRECTS) throw new Error("The website redirects too many times.");
      const next = new URL(res.headers.location, url);
      ({ url, address, family } = await checkUrl(next.href)); // every hop is checked
      continue;
    }

    return { ...res, finalUrl: url.href, chain };
  }
}