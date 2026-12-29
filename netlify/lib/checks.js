// Each check returns: { id, group, status, name, value, why }
// status is "pass", "warn", "fail" or "info"

const DAY = 24 * 60 * 60 * 1000;

function check(id, group, status, name, value, why) {
  return { id, group, status, name, value, why };
}

// ---------- small HTML helpers ----------

// All <meta ...> tags as objects, like { name: "viewport", content: "..." }
export function getMetaTags(html) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  return tags.map((tag) => {
    const attrs = {};
    const re = /([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let m;
    while ((m = re.exec(tag))) {
      attrs[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
    }
    return attrs;
  });
}

function getTitle(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

function short(text, max = 40) {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

// ---------- Security ----------

export function securityChecks(page, httpTry) {
  const h = page.headers;
  const results = [];
  const onHttps = page.finalUrl.startsWith("https://");

  results.push(onHttps
    ? check("https", "Security", "pass", "HTTPS", "Secure",
        "Your site loads over an encrypted connection, so visitors see the padlock.")
    : check("https", "Security", "fail", "HTTPS", "Not secure",
        "Your site loads without encryption, so browsers show it as \"Not secure\"."));

  if (!httpTry) {
    results.push(check("redirect", "Security", "info", "Redirect to HTTPS", "Couldn't test",
      "We couldn't load the http:// version of your site to test this."));
  } else if (httpTry.finalUrl.startsWith("https://")) {
    results.push(check("redirect", "Security", "pass", "Redirect to HTTPS", "Yes",
      "Visitors typing http:// are sent to the secure version automatically."));
  } else {
    results.push(check("redirect", "Security", "fail", "Redirect to HTTPS", "No",
      "Visitors typing http:// stay on the insecure version of your site."));
  }

  const cert = page.cert;
  let sslDaysLeft = null;
  if (!cert) {
    results.push(check("ssl", "Security", "fail", "SSL certificate", "None",
      "Your site has no SSL certificate, so it can't use HTTPS."));
  } else if (!cert.valid) {
    results.push(check("ssl", "Security", "fail", "SSL certificate", cert.error || "Invalid",
      "Browsers will warn visitors that your site isn't safe. Renew or fix the certificate."));
  } else {
    sslDaysLeft = Math.floor((new Date(cert.validTo) - Date.now()) / DAY);
    results.push(sslDaysLeft < 14
      ? check("ssl", "Security", "warn", "SSL certificate", `Expires in ${sslDaysLeft} days`,
          "Your certificate expires soon. Make sure auto-renew is on.")
      : check("ssl", "Security", "pass", "SSL certificate", `Valid · ${sslDaysLeft} days left`,
          "Your certificate is valid. Make sure auto-renew is on."));
  }

  const hsts = h["strict-transport-security"];
  results.push(hsts
    ? check("hsts", "Security", "pass", "Strict-Transport-Security", "Set",
        "Browsers are told to always use HTTPS for your site.")
    : check("hsts", "Security", "fail", "Strict-Transport-Security", "Missing",
        "Tells browsers to always use HTTPS for your site."));

  const csp = h["content-security-policy"];
  const cspReport = h["content-security-policy-report-only"];
  results.push(csp
    ? check("csp", "Security", "pass", "Content-Security-Policy", "Set",
        "Limits which scripts can run on your pages, blocking injected code.")
    : cspReport
      ? check("csp", "Security", "warn", "Content-Security-Policy", "Report-only",
          "Your policy only reports problems. Switch it on once nothing breaks.")
      : check("csp", "Security", "fail", "Content-Security-Policy", "Missing",
          "Limits which scripts can run on your pages, blocking injected code."));

  const xfo = h["x-frame-options"];
  const frameAncestors = (csp || "").includes("frame-ancestors");
  results.push(xfo || frameAncestors
    ? check("frame", "Security", "pass", "Clickjacking protection",
        xfo ? "X-Frame-Options set" : "frame-ancestors set",
        "Other sites cannot secretly embed your pages to trick visitors.")
    : check("frame", "Security", "warn", "Clickjacking protection", "Missing",
        "Other sites could embed your pages in a hidden frame to trick visitors."));

  return { results, sslDaysLeft };
}

// ---------- Setup ----------

export function setupChecks(page) {
  const html = page.body;
  const metas = getMetaTags(html);
  const results = [];

  const viewport = metas.find((m) => (m.name || "").toLowerCase() === "viewport");
  results.push(viewport
    ? check("viewport", "Setup", "pass", "Mobile-friendly setup", "Viewport set",
        "Your pages scale properly on phones.")
    : check("viewport", "Setup", "fail", "Mobile-friendly setup", "Missing",
        "Without a viewport tag, phones show a tiny zoomed-out desktop page."));

  const title = getTitle(html);
  results.push(title
    ? check("title", "Setup", "pass", "Page title", `"${short(title)}"`,
        "Shown in Google results and browser tabs.")
    : check("title", "Setup", "fail", "Page title", "Missing",
        "Google and browser tabs have no name to show for your page."));

  const desc = metas.find((m) => (m.name || "").toLowerCase() === "description");
  const descText = (desc?.content || "").trim();
  results.push(descText
    ? check("meta", "Setup", "pass", "Meta description", `${descText.length} characters`,
        "Google can show this summary under your title.")
    : check("meta", "Setup", "warn", "Meta description", "Missing",
        "Google shows this summary under your title. Without it, Google picks random text."));

  return { results };
}