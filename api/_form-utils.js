const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const X_HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
const MIN_SUBMIT_MS = 2000;
const HONEYPOT_FIELDS = ["_gotcha", "website_confirm", "company", "company_website"];
const BITCOIN_RE = /\b(bitcoin|btc|satoshi|lightning(?:\s+network)?|taproot|nostr)\b/i;
const JOURNAL_CFP_RE =
  /\b(call for papers|cfp|scopus|pubmed|manuscript|impact factor|international journal|journal of|peer[- ]reviewed journal|web of science)\b/i;
const ACADEMIC_OR_MEDICAL_RE =
  /\b(ieee|academic conference|springer|elsevier|mdpi|diabetes|oncology|nursing conference|cardiology|clinical medicine|medical conference|pharmaceutical)\b/i;

export const FORMSPREE_SUBMIT_EVENT = "https://formspree.io/f/xpqwvrzk";
export const FORMSPREE_CONTACT = "https://formspree.io/f/xykzrjqg";

export function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export function redirect(location) {
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
    },
  });
}

export function wantsHtml(request) {
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html") && !accept.includes("application/json");
}

export function methodNotAllowed() {
  return json(405, { ok: false, error: "Use POST to submit this form." }, { Allow: "POST" });
}

export async function parseBody(request) {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  const raw = await request.text();
  if (!raw) return {};

  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      const error = new Error("Send a valid JSON object.");
      error.status = 400;
      throw error;
    }
  }

  if (
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data") ||
    !contentType
  ) {
    if (contentType.includes("multipart/form-data")) {
      const error = new Error("Submit the form as JSON or URL-encoded fields.");
      error.status = 400;
      throw error;
    }
    return Object.fromEntries(collectSearchParams(raw));
  }

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch {
    // Fall through to URL-encoded parsing.
  }
  return Object.fromEntries(collectSearchParams(raw));
}

function collectSearchParams(raw) {
  const out = {};
  for (const [key, value] of new URLSearchParams(raw)) {
    if (Object.prototype.hasOwnProperty.call(out, key)) {
      if (!Array.isArray(out[key])) out[key] = [out[key]];
      out[key].push(value);
    } else {
      out[key] = value;
    }
  }
  return Object.entries(out);
}

export function asString(value) {
  if (Array.isArray(value)) return asString(value[0]);
  if (value == null) return "";
  if (typeof value === "boolean") return value ? "yes" : "";
  return String(value).trim();
}

export function isTruthy(value) {
  const normalized = asString(value).toLowerCase();
  return normalized === "yes" || normalized === "on" || normalized === "true" || normalized === "1";
}

export function isValidEmail(value) {
  return EMAIL_RE.test(asString(value));
}

export function isValidHttpUrl(value) {
  try {
    const url = new URL(asString(value));
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseXHandle(value) {
  const raw = asString(value);
  if (!raw) return "";

  let candidate = raw;
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : /^(?:www\.)?(?:x|twitter)\.com\//i.test(raw)
      ? `https://${raw}`
      : "";
  if (withProtocol) {
    try {
      const url = new URL(withProtocol);
      const host = url.hostname.replace(/^www\./i, "").toLowerCase();
      if (host !== "x.com" && host !== "twitter.com") return "";
      candidate = url.pathname.split("/").filter(Boolean)[0] || "";
    } catch {
      return "";
    }
  }

  const handle = candidate.replace(/^@/, "").trim();
  return X_HANDLE_RE.test(handle) ? handle : "";
}

export function honeypotFilled(fields) {
  return HONEYPOT_FIELDS.some((name) => asString(fields[name]));
}

export function submittedTooFast(fields, now = Date.now()) {
  const loadedAt = Number(asString(fields._loadedAt) || asString(fields.form_started));
  if (!Number.isFinite(loadedAt) || loadedAt <= 0) return false;
  return now - loadedAt < MIN_SUBMIT_MS;
}

export function looksLikeAcademicSpam(fields) {
  const text = [
    fields.event_name,
    fields.website,
    fields.venue,
    fields.city,
    fields.country,
    fields.contact_name,
    fields.message,
    fields.firstName,
    fields.lastName,
    fields.name,
    fields.x,
    fields.x_handle,
    fields.linkedin,
    fields.topics,
    fields.conferences,
    fields.email,
  ]
    .map(asString)
    .join(" ");

  if (JOURNAL_CFP_RE.test(text)) return true;
  if (ACADEMIC_OR_MEDICAL_RE.test(text) && !BITCOIN_RE.test(text)) return true;
  return false;
}

export function publicFields(fields, allowed) {
  const out = {};
  for (const key of allowed) {
    if (fields[key] == null) continue;
    const value = asString(fields[key]);
    if (value) out[key] = value;
  }
  return out;
}

export async function deliverSubmission({ type, fields, formspreeUrl }) {
  const submittedAt = new Date().toISOString();
  const payload = { type, form_type: type, submittedAt, ...fields };
  const webhookUrl = process.env.POC_WEBHOOK_URL;
  const webhookSecret = process.env.POC_WEBHOOK_SECRET;

  if (webhookUrl && webhookSecret) {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${webhookSecret}`,
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const error = new Error("The submission could not be delivered. Please try again.");
      error.status = 502;
      throw error;
    }
    return { delivered: "webhook", submittedAt };
  }

  if (!formspreeUrl) {
    const error = new Error("The submission could not be delivered. Please try again.");
    error.status = 502;
    throw error;
  }

  const response = await fetch(formspreeUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      ...fields,
      _subject:
        type === "submit_event"
          ? "Proof of Conference — Event Submission"
          : type === "submit_speaker"
            ? "Proof of Conference — Speaker Submission"
            : "Proof of Conference — Contact Form Submission",
      form_type: type,
      submittedAt,
    }),
  });
  if (!response.ok) {
    const error = new Error("The submission could not be delivered. Please try again.");
    error.status = 502;
    throw error;
  }
  return { delivered: "formspree", submittedAt };
}

export function finish(request, { status, body, successPath, errorPath }) {
  if (wantsHtml(request)) {
    if (status >= 200 && status < 300) {
      return redirect(`${successPath}?submitted=1`);
    }
    const message = encodeURIComponent(body.error || "Please check the form and try again.");
    return redirect(`${errorPath}?error=${message}`);
  }
  return json(status, body);
}

export async function toWebRequest(req) {
  if (typeof Request !== "undefined" && req instanceof Request) return req;

  const host = req.headers?.host || "localhost";
  const url = `https://${host}${req.url || "/"}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers || {})) {
    if (value == null) continue;
    headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
  }

  let body;
  if (req.method !== "GET" && req.method !== "HEAD") {
    if (req.body == null) {
      body = await readNodeStream(req);
    } else if (typeof req.body === "string" || Buffer.isBuffer(req.body)) {
      body = req.body;
    } else if (typeof req.body === "object") {
      const contentType = String(req.headers?.["content-type"] || "");
      if (contentType.includes("application/x-www-form-urlencoded")) {
        body = new URLSearchParams(flatten(req.body)).toString();
        if (!headers.get("content-type")) {
          headers.set("content-type", "application/x-www-form-urlencoded");
        }
      } else {
        body = JSON.stringify(req.body);
        if (!headers.get("content-type")) headers.set("content-type", "application/json");
      }
    }
  }

  return new Request(url, { method: req.method || "GET", headers, body });
}

export async function sendNodeResponse(res, response) {
  res.statusCode = response.status;
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : (() => {
          const value = response.headers.get("set-cookie");
          return value ? [value] : [];
        })();
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  if (setCookies.length) {
    res.setHeader("Set-Cookie", setCookies);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  res.end(buffer);
}

export async function runNodeHandler(req, res, webHandler) {
  const request = await toWebRequest(req);
  const response = await webHandler(request);
  await sendNodeResponse(res, response);
}

function flatten(body) {
  const out = {};
  for (const [key, value] of Object.entries(body)) {
    out[key] = asString(value);
  }
  return out;
}

function readNodeStream(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
