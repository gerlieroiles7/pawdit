import { safeFetch } from "../lib/safeFetch.js";
import { securityChecks, setupChecks } from "../lib/checks.js";
import { scoreChecks } from "../lib/score.js";

// Turn technical errors into words a visitor understands
function friendly(err) {
  if (err.code) return "We couldn't connect to that website. It may be down or blocking checks.";
  return err.message;
}

export default async (req) => {
  const input = (new URL(req.url).searchParams.get("url") || "").trim();
  if (!input) {
    return Response.json({ error: "Please enter a website address." }, { status: 400 });
  }
  // keep only the domain: "https://shop.ph/about" -> "shop.ph"
  const host = input.replace(/^https?:\/\//i, "").split(/[/?#]/)[0];

  // Fetch the https and http versions at the same time
  const [secure, plain] = await Promise.allSettled([
    safeFetch("https://" + host),
    safeFetch("http://" + host),
  ]);

  const page = secure.status === "fulfilled" ? secure.value
    : plain.status === "fulfilled" ? plain.value
    : null;

  if (!page) {
    return Response.json({ error: friendly(secure.reason) }, { status: 400 });
  }

  const httpTry = plain.status === "fulfilled" ? plain.value : null;
  const security = securityChecks(page, httpTry);
  const setup = setupChecks(page);
  const checks = [...security.results, ...setup.results];
  const summary = scoreChecks(checks);

  return Response.json({
    url: host,
    finalUrl: page.finalUrl,
    checkedAt: new Date().toISOString(),
    ttfb: page.ttfb,
    sslDaysLeft: security.sslDaysLeft,
    cert: page.cert,
     ...summary,
    checks,
  });
};