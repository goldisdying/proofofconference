#!/usr/bin/env node
import { GET as bookingResponseGet, HEAD as bookingResponseHead } from "../api/_booking-response.js";
import { POST as bookingRequestPost } from "../api/booking-request.js";
import {
  BOOKING_CHOICES,
  buildResponseLinks,
  buildSpeakerEmailHtml,
  signBookingToken,
  verifyBookingToken,
} from "../api/_booking-response-utils.js";

const calls = [];
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  calls.push({
    url: String(url),
    headers: options.headers || {},
    body: options.body ? JSON.parse(options.body) : null,
  });
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function loadedAt(offsetMs = 5000) {
  return String(Date.now() - offsetMs);
}

const sample = {
  requestId: "req_test_123",
  speakerSlug: "neil-jacobs",
  speakerName: "Neil Jacobs",
  organizerName: "Ada Organizer",
  organizerEmail: "ada@example.com",
  eventName: "Bitcoin Alps 2027",
};

const results = [];

async function check(name, fn) {
  calls.length = 0;
  await fn();
  results.push(name);
}

try {
  process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
  process.env.POC_WEBHOOK_SECRET = "test-booking-secret";
  delete process.env.X_OAUTH_SESSION_SECRET;

  await check("signs and verifies a valid token", async () => {
    const token = signBookingToken({ ...sample, choice: "yes" });
    const verified = verifyBookingToken(token);
    assert(verified.ok, "valid token should verify");
    assert(verified.payload.choice === "yes", "verified payload should keep the choice");
    assert(verified.payload.eventName === sample.eventName, "verified payload should keep the event name");
    assert(verified.payload.exp > Date.now(), "token should expire in the future");
  });

  await check("rejects a tampered token", async () => {
    const token = signBookingToken({ ...sample, choice: "call" });
    const [body, signature] = token.split(".");
    const tamperedBody = Buffer.from(
      JSON.stringify({ ...sample, choice: "no", exp: Date.now() + 60_000 }),
      "utf8",
    )
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const verified = verifyBookingToken(`${tamperedBody}.${signature}`);
    assert(!verified.ok && verified.reason === "invalid", "tampered payload must fail verification");
    const flipped = `${body}.${signature.slice(0, -2)}aa`;
    const flippedResult = verifyBookingToken(flipped);
    assert(!flippedResult.ok, "tampered signature must fail verification");
  });

  await check("rejects an expired token", async () => {
    const token = signBookingToken({ ...sample, choice: "more_info", exp: Date.now() - 1000 });
    const verified = verifyBookingToken(token);
    assert(!verified.ok && verified.reason === "expired", "expired token should be rejected");
  });

  await check("builds four signed action URLs", async () => {
    const links = buildResponseLinks(sample);
    for (const choice of ["yes", "call", "more_info", "no"]) {
      assert(links[choice].startsWith("https://www.proofofconference.com/api/booking-response?token="), `${choice} link should use the production response endpoint`);
      const token = new URL(links[choice]).searchParams.get("token");
      const verified = verifyBookingToken(token);
      assert(verified.ok && verified.payload.choice === choice, `${choice} token should verify`);
    }
  });

  await check("renders a 4-button speaker email", async () => {
    const links = buildResponseLinks(sample);
    const html = buildSpeakerEmailHtml({ ...sample, message: "Keynote on Saturday.", responseLinks: links });
    for (const choice of Object.values(BOOKING_CHOICES)) {
      const encoded = choice.label.replace(/'/g, "&#39;");
      assert(html.includes(choice.label) || html.includes(encoded), `email should include ${choice.label}`);
    }
    assert(html.includes("#F7931A"), "Yes button should use Bitcoin orange");
    assert(html.includes(links.yes) && html.includes(links.call) && html.includes(links.more_info) && html.includes(links.no), "email should include all four action URLs");
    assert(html.includes("Bitcoin Alps 2027"), "email should include the event name");
    assert(html.includes("ada@example.com"), "email should include the organizer email");
    assert(!html.includes("Maybe / depends on details"), "email should not include the retired Maybe button");
  });

  await check("HEAD does not record a response", async () => {
    const token = signBookingToken({ ...sample, choice: "yes" });
    const response = await bookingResponseHead(
      new Request(`https://www.proofofconference.com/api/booking-response?token=${encodeURIComponent(token)}`, {
        method: "HEAD",
      }),
    );
    assert(response.status === 204, `HEAD should return 204, got ${response.status}`);
    assert(calls.length === 0, "HEAD must not notify the webhook");
  });

  await check("GET records a valid response and renders confirmation HTML", async () => {
    const token = signBookingToken({ ...sample, choice: "yes" });
    const response = await bookingResponseGet(
      new Request(`https://www.proofofconference.com/api/booking-response?token=${encodeURIComponent(token)}`, {
        method: "GET",
        headers: { Accept: "text/html" },
      }),
    );
    const html = await response.text();
    assert(response.status === 200, `valid GET should return 200, got ${response.status}`);
    assert(
      html.includes("Got it — we let Neil know you're interested in speaking at Bitcoin Alps 2027")
        || html.includes("Got it — we let Neil know you&#39;re interested in speaking at Bitcoin Alps 2027"),
      "confirmation page should describe the recorded yes response",
    );
    assert(html.includes("Back to Proof of Conference"), "confirmation page should link back to the site");
    assert(calls.length === 1, "valid GET should notify the webhook once");
    assert(calls[0].url === "https://hooks.example.test/poc", "GET should POST to the test webhook, never production");
    assert(calls[0].body.type === "booking_response", "webhook payload type should be booking_response");
    assert(calls[0].body.choice === "yes", "webhook payload should include the choice");
    assert(calls[0].body.choiceLabel === "Yes, I'm interested", "webhook payload should include the choice label");
    assert(calls[0].body.requestId === sample.requestId, "webhook payload should include the requestId");
    assert(calls[0].headers.Authorization === "Bearer test-booking-secret", "webhook should be signed with the bearer secret");
  });

  await check("GET shows a friendly error for invalid and expired tokens", async () => {
    const invalid = await bookingResponseGet(
      new Request("https://www.proofofconference.com/api/booking-response?token=not-a-token", { method: "GET" }),
    );
    const invalidHtml = await invalid.text();
    assert(invalid.status === 400, "invalid token should return 400");
    assert(/invalid/i.test(invalidHtml), "invalid token should show a friendly error page");
    assert(calls.length === 0, "invalid token must not notify the webhook");

    const expiredToken = signBookingToken({ ...sample, choice: "no", exp: Date.now() - 5 });
    const expired = await bookingResponseGet(
      new Request(`https://www.proofofconference.com/api/booking-response?token=${encodeURIComponent(expiredToken)}`, {
        method: "GET",
      }),
    );
    const expiredHtml = await expired.text();
    assert(expired.status === 410, "expired token should return 410");
    assert(/expired/i.test(expiredHtml), "expired token should show a friendly error page");
    assert(calls.length === 0, "expired token must not notify the webhook");
  });

  await check("speaker booking request attaches response links and email HTML", async () => {
    const response = await bookingRequestPost(
      new Request("http://localhost/api/booking-request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          speaker_slug: "neil-jacobs",
          organizer_name: "Ada Organizer",
          organizer_email: "ada@example.com",
          event_name: "Bitcoin Alps 2027",
          event_date: "2027-06-12",
          message: "We would love a keynote.",
          _loadedAt: loadedAt(),
        }),
      }),
    );
    const body = await response.json();
    assert(response.status === 200 && body.ok === true, `booking request should succeed, got ${response.status} ${JSON.stringify(body)}`);
    assert(calls.length === 1, "booking request should notify the webhook once");
    assert(calls[0].body.type === "booking_request", "webhook type should be booking_request");
    assert(calls[0].body.response_links.yes, "webhook should include the yes response link");
    assert(calls[0].body.response_links.call, "webhook should include the call response link");
    assert(calls[0].body.response_links.more_info, "webhook should include the more_info response link");
    assert(calls[0].body.response_links.no, "webhook should include the no response link");
    assert(
      calls[0].body.speaker_email_html.includes("Let's set up a call")
        || calls[0].body.speaker_email_html.includes("Let&#39;s set up a call"),
      "webhook should include speaker email HTML",
    );
    assert(calls[0].body.speaker_email_html.includes("I need more information"), "speaker email should include the more information button");
    assert(calls[0].body.speaker_email_html.includes("2027-06-12"), "speaker email should include the event date");
    assert(!String(calls[0].url).includes("proofofconference.com"), "verification must not hit the live production webhook");
  });

  console.log(`Booking response checks passed (${results.length}):`);
  for (const name of results) console.log(`- ${name}`);
} catch (error) {
  console.error(error.message || error);
  process.exitCode = 1;
} finally {
  globalThis.fetch = originalFetch;
  delete process.env.POC_WEBHOOK_URL;
  delete process.env.POC_WEBHOOK_SECRET;
}
