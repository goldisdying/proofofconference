import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SITE_ORIGIN = "https://www.proofofconference.com";
export const BOOKING_RESPONSE_PATH = "/api/booking-response";
export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const BOOKING_CHOICES = {
  yes: {
    choice: "yes",
    label: "Yes, I'm interested",
    confirmation: (speakerFirstName, eventName) =>
      `Got it — we let ${speakerFirstName} know you're interested in speaking at ${eventName}`,
  },
  call: {
    choice: "call",
    label: "Let's set up a call",
    confirmation: (speakerFirstName, eventName) =>
      `Got it — we let ${speakerFirstName} know you'd like to set up a call about speaking at ${eventName}`,
  },
  more_info: {
    choice: "more_info",
    label: "I need more information",
    confirmation: (speakerFirstName, eventName) =>
      `Got it — we let ${speakerFirstName} know you need more information about speaking at ${eventName}`,
  },
  no: {
    choice: "no",
    label: "No, not available",
    confirmation: (speakerFirstName, eventName) =>
      `Got it — we let ${speakerFirstName} know you're not available for ${eventName}`,
  },
};

export const BOOKING_CHOICE_ORDER = ["yes", "call", "more_info", "no"];

export function bookingSecret() {
  return (process.env.POC_WEBHOOK_SECRET || process.env.X_OAUTH_SESSION_SECRET || "").trim();
}

export function newRequestId() {
  return randomBytes(16).toString("hex");
}

export function speakerFirstName(speakerName) {
  const name = String(speakerName || "").trim();
  return name.split(/\s+/)[0] || "the speaker";
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function signBookingToken(fields, { now = Date.now(), secret = bookingSecret() } = {}) {
  if (!secret) {
    const error = new Error("Booking response signing is not configured.");
    error.status = 500;
    throw error;
  }

  const payload = canonicalPayload({
    ...fields,
    exp: Number(fields.exp) > 0 ? Number(fields.exp) : now + TOKEN_TTL_MS,
  });
  const body = base64Url(Buffer.from(JSON.stringify(payload), "utf8"));
  const signature = createHmac("sha256", secret).update(body).digest();
  return `${body}.${base64Url(signature)}`;
}

export function verifyBookingToken(token, { now = Date.now(), secret = bookingSecret() } = {}) {
  if (!secret) return { ok: false, reason: "unconfigured" };
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return { ok: false, reason: "invalid" };
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "invalid" };
  }

  const [body, signature] = parts;
  let provided;
  try {
    provided = Buffer.from(signature, "base64url");
  } catch {
    return { ok: false, reason: "invalid" };
  }

  const expected = createHmac("sha256", secret).update(body).digest();
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return { ok: false, reason: "invalid" };
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "invalid" };
  }

  const payload = canonicalPayload(parsed);
  if (!isCompletePayload(payload)) return { ok: false, reason: "invalid" };
  if (payload.exp < now) return { ok: false, reason: "expired", payload };
  return { ok: true, payload };
}

export function bookingActionUrl(token, origin = SITE_ORIGIN) {
  return `${origin}${BOOKING_RESPONSE_PATH}?token=${encodeURIComponent(token)}`;
}

export function buildResponseLinks(fields, options = {}) {
  const links = {};
  for (const choice of BOOKING_CHOICE_ORDER) {
    const token = signBookingToken({ ...fields, choice }, options);
    links[choice] = bookingActionUrl(token, options.origin || SITE_ORIGIN);
  }
  return links;
}

export function buildSpeakerEmailHtml({
  speakerName,
  organizerName,
  organizerEmail,
  eventName,
  eventDate = "",
  message = "",
  responseLinks,
}) {
  const safeSpeaker = escapeHtml(speakerName);
  const safeOrganizer = escapeHtml(organizerName);
  const safeEmail = escapeHtml(organizerEmail);
  const safeEvent = escapeHtml(eventName);
  const safeDate = escapeHtml(eventDate);
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br />");
  const firstName = escapeHtml(speakerFirstName(speakerName));

  const buttons = [
    emailButton(responseLinks.yes, BOOKING_CHOICES.yes.label, {
      background: "#F7931A",
      color: "#1a0d00",
      border: "#F7931A",
    }),
    emailButton(responseLinks.call, BOOKING_CHOICES.call.label, {
      background: "#1f2933",
      color: "#f8fafc",
      border: "#1f2933",
    }),
    emailButton(responseLinks.more_info, BOOKING_CHOICES.more_info.label, {
      background: "#334155",
      color: "#f8fafc",
      border: "#334155",
    }),
    emailButton(responseLinks.no, BOOKING_CHOICES.no.label, {
      background: "#ffffff",
      color: "#475569",
      border: "#cbd5e1",
    }),
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Speaking request: ${safeEvent}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .poc-btn-col { display: block !important; width: 100% !important; padding: 0 0 10px 0 !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#f4f1ea;color:#1f2933;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f1ea;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #eadfce;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#111111;padding:20px 24px;">
              <p style="margin:0;color:#F7931A;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;">Proof of Conference</p>
              <h1 style="margin:8px 0 0;color:#ffffff;font-size:22px;line-height:1.3;">Speaking request for ${safeSpeaker}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">Hi ${firstName},</p>
              <p style="margin:0 0 20px;font-size:16px;line-height:1.5;">${safeOrganizer} sent a booking request for <strong>${safeEvent}</strong>. Reply with one tap — no login needed.</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;background:#faf7f2;border:1px solid #eadfce;border-radius:12px;">
                <tr>
                  <td style="padding:16px 18px;font-size:14px;line-height:1.6;color:#334155;">
                    <strong>Organizer:</strong> ${safeOrganizer}<br />
                    <strong>Email:</strong> <a href="mailto:${safeEmail}" style="color:#F7931A;text-decoration:none;">${safeEmail}</a><br />
                    <strong>Event:</strong> ${safeEvent}
                    ${safeDate ? `<br /><strong>Date:</strong> ${safeDate}` : ""}
                    ${safeMessage ? `<br /><strong>Message:</strong><br />${safeMessage}` : ""}
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="poc-btn-col" width="50%" valign="top" style="padding:0 6px 10px 0;">${buttons[0]}</td>
                  <td class="poc-btn-col" width="50%" valign="top" style="padding:0 0 10px 6px;">${buttons[1]}</td>
                </tr>
                <tr>
                  <td class="poc-btn-col" width="50%" valign="top" style="padding:0 6px 0 0;">${buttons[2]}</td>
                  <td class="poc-btn-col" width="50%" valign="top" style="padding:0 0 0 6px;">${buttons[3]}</td>
                </tr>
              </table>
              <p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#64748b;">These links expire in 30 days. If a button does not work, reply to this email or contact Proof of Conference.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function confirmationPage({ title, heading, body, tone = "ok" }) {
  const accent = tone === "ok" ? "#F7931A" : "#ff6b6b";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background:
        radial-gradient(900px 400px at 10% -10%, rgba(247, 147, 26, 0.18), transparent 55%),
        #070707;
      color: #f6f1e8;
      font-family: "Plus Jakarta Sans", system-ui, sans-serif;
      line-height: 1.6;
    }
    main {
      width: min(560px, calc(100% - 32px));
      margin: 48px auto;
      padding: 28px 22px;
      border: 1px solid #262626;
      border-radius: 22px;
      background: #141414;
    }
    .kicker {
      margin: 0 0 10px;
      color: ${accent};
      font-size: 0.78rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    h1 { margin: 0 0 12px; font-size: clamp(1.4rem, 4vw, 1.9rem); line-height: 1.25; }
    p { margin: 0 0 18px; color: #d6cfc4; }
    a.home { color: #a39b90; font-size: 0.92rem; }
    a.home:hover { color: #F7931A; }
  </style>
</head>
<body>
  <main>
    <p class="kicker">Proof of Conference</p>
    <h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(body)}</p>
    <a class="home" href="${SITE_ORIGIN}/">Back to Proof of Conference</a>
  </main>
</body>
</html>`;
}

export function htmlResponse(status, html) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function notifyBookingWebhook(payload) {
  const webhookUrl = process.env.POC_WEBHOOK_URL;
  const webhookSecret = process.env.POC_WEBHOOK_SECRET;
  if (!webhookUrl || !webhookSecret) {
    const error = new Error("The response could not be delivered. Please try again.");
    error.status = 502;
    throw error;
  }

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${webhookSecret}`,
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const error = new Error("The response could not be delivered. Please try again.");
    error.status = 502;
    throw error;
  }
}

function canonicalPayload(fields = {}) {
  return {
    requestId: asTrimmed(fields.requestId),
    speakerSlug: asTrimmed(fields.speakerSlug),
    speakerName: asTrimmed(fields.speakerName),
    organizerName: asTrimmed(fields.organizerName),
    organizerEmail: asTrimmed(fields.organizerEmail),
    eventName: asTrimmed(fields.eventName),
    choice: asTrimmed(fields.choice),
    exp: Number(fields.exp) || 0,
  };
}

function isCompletePayload(payload) {
  return Boolean(
    payload.requestId
    && payload.speakerSlug
    && payload.speakerName
    && payload.organizerName
    && payload.organizerEmail
    && payload.eventName
    && BOOKING_CHOICES[payload.choice]
    && payload.exp > 0,
  );
}

function emailButton(href, label, colors) {
  const safeHref = escapeHtml(href);
  const safeLabel = escapeHtml(label);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td align="center" bgcolor="${colors.background}" style="border-radius:10px;border:1px solid ${colors.border};">
        <a href="${safeHref}" style="display:block;padding:14px 12px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;line-height:1.3;color:${colors.color};text-decoration:none;border-radius:10px;">${safeLabel}</a>
      </td>
    </tr>
  </table>`;
}

function asTrimmed(value) {
  return value == null ? "" : String(value).trim();
}

function base64Url(buffer) {
  return Buffer.from(buffer)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
