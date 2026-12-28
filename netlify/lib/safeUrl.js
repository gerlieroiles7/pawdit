import net from "node:net";
import dns from "node:dns/promises";

// true = private or unsafe address that we must never fetch
export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    if (x.startsWith("::ffff:")) return isPrivateIp(x.slice(7));
    return x === "::" || x === "::1" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe80");
  }
  return true; // not a valid IP: treat as unsafe
}

export async function checkUrl(input) {
  let url;
  try {
    url = new URL(input.includes("://") ? input : "https://" + input);
  } catch {
    throw new Error("That doesn't look like a website address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https addresses can be checked.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new Error("Only normal website ports (80 and 443) can be checked.");
  }
  if (url.username || url.password) {
    throw new Error("Addresses with a username or password can't be checked.");
  }
  const host = url.hostname;
  if (net.isIP(host.replace(/^\[|\]$/g, ""))) {
    throw new Error("Please enter a domain name, not an IP address.");
  }
  if (host === "localhost" || !host.includes(".") || host.endsWith(".local")) {
    throw new Error("That isn't a public website address.");
  }
  let addresses;
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error("We couldn't find that website. Check the spelling.");
  }
  if (addresses.some((a) => isPrivateIp(a.address))) {
    throw new Error("That address points to a private network, so we can't check it.");
  }
  return { url, address: addresses[0].address, family: addresses[0].family };
}