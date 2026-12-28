import { checkUrl } from "../lib/safeUrl.js";

export default async (req) => {
  const input = new URL(req.url).searchParams.get("url") || "";
  try {
    const r = await checkUrl(input);
    return Response.json({ ok: true, host: r.url.hostname, ip: r.address });
  } catch (e) {
    return Response.json({ ok: false, error: e.message }, { status: 400 });
  }
};