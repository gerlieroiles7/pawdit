import { safeFetch } from "../lib/safeFetch.js";

export default async (req) => {
  const input = new URL(req.url).searchParams.get("url") || "";
  try {
    const r = await safeFetch(input);
    return Response.json({
      ok: true,
      status: r.status,
      finalUrl: r.finalUrl,
      chain: r.chain,
      ttfb: r.ttfb,
      compression: r.headers["content-encoding"] || "none",
      cert: r.cert,
      htmlSize: r.body.length,
      truncated: r.truncated,
    });
  } catch (e) {
    return Response.json({ ok: false, error: e.message }, { status: 400 });
  }
};