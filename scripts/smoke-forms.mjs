#!/usr/bin/env node
import { POST as submitEvent } from "../api/submit-event.js";
import { POST as submitSpeaker } from "../api/submit-speaker.js";
import { POST as contact } from "../api/contact.js";
import { POST as bookingRequest } from "../api/booking-request.js";
import { parseXHandle } from "../api/_form-utils.js";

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

function loadedAt(offsetMs = 5000) {
  return String(Date.now() - offsetMs);
}

function jsonRequest(path, body) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
}

function formRequest(path, body) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(body).toString(),
  });
}

async function read(response) {
  return { status: response.status, body: await response.json() };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const validEvent = {
  event_name: "Bitcoin Alps Meetup",
  start_date: "2027-06-12",
  end_date: "2027-06-13",
  city: "Innsbruck",
  country: "Austria",
  venue: "Congress Hall",
  expected_attendance: "Under 500",
  website: "https://example.com/bitcoin-alps",
  contact_name: "Ada Organizer",
  email: "ada@example.com",
  discount_code: "No",
  bitcoin_only: "yes",
  agree_terms: "yes",
  _loadedAt: loadedAt(),
};

const validContact = {
  name: "Ada Reader",
  email: "ada@example.com",
  topic: "General question",
  message: "I am planning a trip around several Bitcoin conferences next year and want to confirm a listing date.",
  bitcoin_related: "yes",
  _loadedAt: loadedAt(),
};

const validSpeaker = {
  firstName: "Ada",
  lastName: "Speaker",
  x: "@adaspeaks",
  topics: "Bitcoin self-custody, Lightning payments, and conference keynotes",
  conferences: "Bitcoin 2025, BTC Prague 2024",
  email: "ada@example.com",
  _loadedAt: loadedAt(),
};

const validBooking = {
  speaker_slug: "neil-jacobs",
  speaker_name: "Neil Jacobs",
  organizer_name: "Ada Organizer",
  organizer_email: "ada@example.com",
  event_name: "Bitcoin Alps Meetup",
  event_date: "2027-06-12",
  message: "We would like Neil to keynote our Bitcoin meetup in Innsbruck.",
  _loadedAt: loadedAt(),
};

const results = [];

async function check(name, fn) {
  calls.length = 0;
  await fn();
  results.push(name);
}

try {
  delete process.env.POC_WEBHOOK_URL;
  delete process.env.POC_WEBHOOK_SECRET;

  await check("valid submit-event JSON", async () => {
    const { status, body } = await read(await submitEvent(jsonRequest("/api/submit-event", validEvent)));
    assert(status === 200 && body.ok === true, `expected 200 ok, got ${status} ${JSON.stringify(body)}`);
    assert(calls.length === 1, "valid submission should be forwarded once");
    assert(calls[0].url.includes("formspree.io/f/xpqwvrzk"), "should fall back to the submit-event Formspree endpoint");
    assert(calls[0].body.event_name === validEvent.event_name, "forwarded payload should include the event name");
  });

  await check("valid contact urlencoded", async () => {
    const { status, body } = await read(await contact(formRequest("/api/contact", validContact)));
    assert(status === 200 && body.ok === true, `expected 200 ok, got ${status} ${JSON.stringify(body)}`);
    assert(calls[0].url.includes("formspree.io/f/xykzrjqg"), "should fall back to the contact Formspree endpoint");
  });

  await check("honeypot spam is silent", async () => {
    const { status, body } = await read(
      await submitEvent(jsonRequest("/api/submit-event", { ...validEvent, _gotcha: "https://spam.test" })),
    );
    assert(status === 200 && body.ok === true, "honeypot should return silent 200");
    assert(calls.length === 0, "honeypot submissions must not be forwarded");
  });

  await check("website_confirm honeypot is silent", async () => {
    const { status, body } = await read(
      await contact(jsonRequest("/api/contact", { ...validContact, website_confirm: "bot" })),
    );
    assert(status === 200 && body.ok === true, "website_confirm honeypot should return silent 200");
    assert(calls.length === 0, "honeypot submissions must not be forwarded");
  });

  await check("timing spam is dropped", async () => {
    const { status, body } = await read(
      await submitEvent(jsonRequest("/api/submit-event", { ...validEvent, _loadedAt: loadedAt(200) })),
    );
    assert(status === 200 && body.ok === true, "too-fast submissions should be dropped silently");
    assert(calls.length === 0, "too-fast submissions must not be forwarded");
  });

  await check("academic spam is rejected", async () => {
    const { status, body } = await read(
      await submitEvent(
        jsonRequest("/api/submit-event", {
          ...validEvent,
          event_name: "IEEE International Conference on Diabetes Nursing — Call for Papers, Scopus journal",
          website: "https://example.com/ieee-cfp",
        }),
      ),
    );
    assert(status === 400, `academic spam should return 400, got ${status}`);
    assert(/Bitcoin-focused conferences only/i.test(body.error || ""), "academic spam should get the Bitcoin-only message");
    assert(calls.length === 0, "academic spam must not be forwarded");
  });

  await check("missing submit-event fields", async () => {
    const { status, body } = await read(
      await submitEvent(jsonRequest("/api/submit-event", { _loadedAt: loadedAt(), email: "not-an-email" })),
    );
    assert(status === 400 && body.ok === false, "missing fields should return 400");
    assert(body.error, "missing fields should include a helpful error");
    assert(calls.length === 0, "invalid submissions must not be forwarded");
  });

  await check("invalid contact email", async () => {
    const { status, body } = await read(
      await contact(jsonRequest("/api/contact", { ...validContact, email: "nope" })),
    );
    assert(status === 400 && /valid email/i.test(body.error || ""), "invalid email should return a 400");
  });

  await check("webhook URL without secret falls back to Formspree", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    delete process.env.POC_WEBHOOK_SECRET;
    const { status, body } = await read(await submitEvent(jsonRequest("/api/submit-event", validEvent)));
    assert(status === 200 && body.ok === true, "missing secret should still succeed via Formspree");
    assert(calls[0].url.includes("formspree.io/f/xpqwvrzk"), "URL without secret must not call the webhook");
    delete process.env.POC_WEBHOOK_URL;
  });

  await check("webhook secret without URL falls back to Formspree", async () => {
    delete process.env.POC_WEBHOOK_URL;
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { status, body } = await read(await contact(jsonRequest("/api/contact", validContact)));
    assert(status === 200 && body.ok === true, "missing URL should still succeed via Formspree");
    assert(calls[0].url.includes("formspree.io/f/xykzrjqg"), "secret without URL must not call the webhook");
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("webhook delivery when URL and secret are both set", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { status, body } = await read(await submitEvent(jsonRequest("/api/submit-event", validEvent)));
    assert(status === 200 && body.ok === true, "webhook path should succeed");
    assert(calls[0].url === "https://hooks.example.test/poc", "should POST to POC_WEBHOOK_URL");
    assert(calls[0].body.type === "submit_event", "webhook payload should include type");
    assert(calls[0].body.form_type === "submit_event", "webhook payload should include form_type");
    assert(calls[0].body.submittedAt, "webhook payload should include submittedAt");
    assert(calls[0].headers["Content-Type"] === "application/json", "webhook should send JSON");
    assert(calls[0].headers.Authorization === "Bearer test-secret", "webhook should send bearer secret");
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("parse X handles from @name and profile URLs", async () => {
    assert(parseXHandle("@AdaSpeaks") === "AdaSpeaks", "should accept @handle");
    assert(parseXHandle("https://x.com/AdaSpeaks") === "AdaSpeaks", "should accept x.com URLs");
    assert(parseXHandle("https://twitter.com/AdaSpeaks/") === "AdaSpeaks", "should accept twitter.com URLs");
    assert(parseXHandle("not a handle!") === "", "should reject invalid handles");
  });

  await check("valid submit-speaker JSON uses webhook", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", {
        ...validSpeaker,
        x: "https://x.com/adaspeaks",
        linkedin: "https://www.linkedin.com/in/ada-speaker/",
      })),
    );
    assert(status === 200 && body.ok === true, `expected 200 ok, got ${status} ${JSON.stringify(body)}`);
    assert(calls.length === 1, "valid speaker submission should be forwarded once");
    assert(calls[0].url === "https://hooks.example.test/poc", "should POST to POC_WEBHOOK_URL");
    assert(calls[0].body.type === "submit_speaker", "webhook payload should include type");
    assert(calls[0].body.form_type === "submit_speaker", "webhook payload should include form_type");
    assert(calls[0].body.firstName === "Ada", "webhook payload should include firstName");
    assert(calls[0].body.lastName === "Speaker", "webhook payload should include lastName");
    assert(calls[0].body.name === "Ada Speaker", "webhook payload should compose name from first and last");
    assert(calls[0].body.x === "https://x.com/adaspeaks", "webhook payload should include a clean X profile");
    assert(calls[0].body.linkedin === "https://www.linkedin.com/in/ada-speaker", "webhook payload should include a clean LinkedIn profile");
    assert(!calls[0].body.x_handle, "webhook payload should not keep the legacy x_handle field");
    assert(calls[0].headers.Authorization === "Bearer test-secret", "webhook should send bearer secret");
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("speaker conference rows are joined cleanly", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { status, body } = await read(
      await submitSpeaker(
        jsonRequest("/api/submit-speaker", {
          ...validSpeaker,
          conferences: ["  Bitcoin 2024 Nashville  ", "", "BTC Prague 2024"],
        }),
      ),
    );
    assert(status === 200 && body.ok === true, "array conference rows should succeed");
    assert(
      calls[0].body.conferences === "Bitcoin 2024 Nashville\nBTC Prague 2024",
      "webhook should receive trimmed non-empty conference rows",
    );
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("optional speaker email can be omitted", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { email, ...withoutEmail } = validSpeaker;
    const { status, body } = await read(await submitSpeaker(jsonRequest("/api/submit-speaker", withoutEmail)));
    assert(status === 200 && body.ok === true, "speaker submission without email should succeed");
    assert(!calls[0].body.email, "omitted email should not be forwarded");
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("speaker honeypot spam is silent", async () => {
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...validSpeaker, company: "Spam LLC" })),
    );
    assert(status === 200 && body.ok === true, "honeypot should return silent 200");
    assert(calls.length === 0, "honeypot submissions must not be forwarded");
  });

  await check("speaker timing spam is dropped", async () => {
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...validSpeaker, _loadedAt: loadedAt(200) })),
    );
    assert(status === 200 && body.ok === true, "too-fast submissions should be dropped silently");
    assert(calls.length === 0, "too-fast submissions must not be forwarded");
  });

  await check("speaker academic spam is rejected", async () => {
    const { status, body } = await read(
      await submitSpeaker(
        jsonRequest("/api/submit-speaker", {
          ...validSpeaker,
          topics: "IEEE International Conference on Diabetes Nursing — Call for Papers, Scopus journal",
          conferences: "IEEE 2024",
        }),
      ),
    );
    assert(status === 400, `academic spam should return 400, got ${status}`);
    assert(/Bitcoin conference speakers only/i.test(body.error || ""), "academic spam should get the Bitcoin-only message");
    assert(calls.length === 0, "academic spam must not be forwarded");
  });

  await check("legacy speaker name is still accepted", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { firstName, lastName, ...legacySpeaker } = validSpeaker;
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...legacySpeaker, name: "Ada Speaker" })),
    );
    assert(status === 200 && body.ok === true, "legacy name-only submissions should succeed");
    assert(calls[0].body.name === "Ada Speaker", "legacy name should be forwarded");
    assert(!calls[0].body.firstName && !calls[0].body.lastName, "legacy submissions should not invent name parts");
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("speaker first and last name are both required", async () => {
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...validSpeaker, lastName: " " })),
    );
    assert(status === 400 && /last name is required/i.test(body.error || ""), "missing last name should return a 400");
    assert(calls.length === 0, "incomplete names must not be forwarded");
  });

  await check("missing submit-speaker fields", async () => {
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { _loadedAt: loadedAt(), email: "not-an-email" })),
    );
    assert(status === 400 && body.ok === false, "missing fields should return 400");
    assert(body.error, "missing fields should include a helpful error");
    assert(calls.length === 0, "invalid submissions must not be forwarded");
  });

  await check("speaker LinkedIn alone is enough", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { x, ...withoutX } = validSpeaker;
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...withoutX, linkedin: "linkedin.com/in/ada-speaker" })),
    );
    assert(status === 200 && body.ok === true, "LinkedIn-only submissions should succeed");
    assert(calls[0].body.linkedin === "https://www.linkedin.com/in/ada-speaker", "LinkedIn URL should be canonical");
    assert(!calls[0].body.x, "omitted X should not be forwarded");
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("legacy speaker x_handle is accepted as x", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { x, ...withoutX } = validSpeaker;
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...withoutX, x_handle: "@adaspeaks" })),
    );
    assert(status === 200 && body.ok === true, "legacy x_handle submissions should succeed");
    assert(calls[0].body.x === "https://x.com/adaspeaks", "legacy x_handle should be forwarded as x");
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("speaker profile requires X or LinkedIn", async () => {
    const { x, ...withoutX } = validSpeaker;
    const { status, body } = await read(await submitSpeaker(jsonRequest("/api/submit-speaker", withoutX)));
    assert(status === 400 && body.error === "Provide at least one: X or LinkedIn", "missing profiles should explain the requirement");
    assert(calls.length === 0, "submissions without a profile must not be forwarded");
  });

  await check("invalid speaker X handle", async () => {
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...validSpeaker, x: "https://example.com/nope" })),
    );
    assert(status === 400 && /X handle/i.test(body.error || ""), "invalid handle should return a 400");
  });

  await check("invalid speaker LinkedIn profile", async () => {
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...validSpeaker, linkedin: "https://example.com/in/ada" })),
    );
    assert(status === 400 && /LinkedIn profile URL/i.test(body.error || ""), "invalid LinkedIn URL should return a 400");
  });

  await check("invalid optional speaker email", async () => {
    const { status, body } = await read(
      await submitSpeaker(jsonRequest("/api/submit-speaker", { ...validSpeaker, email: "nope" })),
    );
    assert(status === 400 && /valid contact email/i.test(body.error || ""), "invalid email should return a 400");
  });

  await check("speaker webhook requires URL and secret", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    delete process.env.POC_WEBHOOK_SECRET;
    const { status, body } = await read(await submitSpeaker(jsonRequest("/api/submit-speaker", validSpeaker)));
    assert(status === 502 && body.ok === false, "speaker delivery without a secret should fail closed");
    assert(calls.length === 0, "speaker submissions must not fall back to an unrelated Formspree inbox");
    delete process.env.POC_WEBHOOK_URL;
  });

  await check("valid booking request uses webhook", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    process.env.POC_WEBHOOK_SECRET = "test-secret";
    const { status, body } = await read(await bookingRequest(jsonRequest("/api/booking-request", validBooking)));
    assert(status === 200 && body.ok === true, `expected 200 ok, got ${status} ${JSON.stringify(body)}`);
    assert(calls.length === 1, "valid booking request should be forwarded once");
    assert(calls[0].url === "https://hooks.example.test/poc", "should POST to POC_WEBHOOK_URL");
    assert(calls[0].body.type === "booking_request", "webhook payload should include type");
    assert(calls[0].body.form_type === "booking_request", "webhook payload should include form_type");
    assert(calls[0].body.speaker_slug === "neil-jacobs", "webhook payload should include speaker slug");
    assert(calls[0].body.organizer_email === validBooking.organizer_email, "webhook payload should include organizer email");
    assert(calls[0].headers.Authorization === "Bearer test-secret", "webhook should send bearer secret");
    assert(calls[0].body.requestId, "webhook payload should include a requestId");
    assert(calls[0].body.response_links?.yes, "webhook payload should include signed reply links");
    assert(calls[0].body.response_links?.call, "webhook payload should include the call reply link");
    assert(calls[0].body.response_links?.more_info, "webhook payload should include the more-info reply link");
    assert(calls[0].body.response_links?.no, "webhook payload should include the no reply link");
    assert(calls[0].body.speaker_email_html?.includes("Let's set up a call") || calls[0].body.speaker_email_html?.includes("Let&#39;s set up a call"), "webhook payload should include speaker email HTML");
    assert(!JSON.stringify(body).includes("neil@"), "API response must not expose the speaker booking email");
    assert(!JSON.stringify(calls[0].body).includes("neil@proofofconference.com"), "webhook payload must not include the speaker booking email");
    delete process.env.POC_WEBHOOK_URL;
    delete process.env.POC_WEBHOOK_SECRET;
  });

  await check("booking honeypot spam is silent", async () => {
    const { status, body } = await read(
      await bookingRequest(jsonRequest("/api/booking-request", { ...validBooking, _gotcha: "https://spam.test" })),
    );
    assert(status === 200 && body.ok === true, "honeypot should return silent 200");
    assert(calls.length === 0, "honeypot submissions must not be forwarded");
  });

  await check("booking timing spam is dropped", async () => {
    const { status, body } = await read(
      await bookingRequest(jsonRequest("/api/booking-request", { ...validBooking, _loadedAt: loadedAt(200) })),
    );
    assert(status === 200 && body.ok === true, "too-fast submissions should be dropped silently");
    assert(calls.length === 0, "too-fast submissions must not be forwarded");
  });

  await check("missing booking fields", async () => {
    const { status, body } = await read(
      await bookingRequest(jsonRequest("/api/booking-request", { _loadedAt: loadedAt(), organizer_email: "nope" })),
    );
    assert(status === 400 && body.ok === false, "missing fields should return 400");
    assert(body.error, "missing fields should include a helpful error");
    assert(calls.length === 0, "invalid submissions must not be forwarded");
  });

  await check("booking request rejects other speakers", async () => {
    const { status, body } = await read(
      await bookingRequest(jsonRequest("/api/booking-request", { ...validBooking, speaker_slug: "someone-else" })),
    );
    assert(status === 400 && /Neil Jacobs/i.test(body.error || ""), "other speaker slugs should be rejected");
    assert(calls.length === 0, "out-of-scope booking requests must not be forwarded");
  });

  await check("booking webhook requires URL and secret", async () => {
    process.env.POC_WEBHOOK_URL = "https://hooks.example.test/poc";
    delete process.env.POC_WEBHOOK_SECRET;
    const { status, body } = await read(await bookingRequest(jsonRequest("/api/booking-request", validBooking)));
    assert(status === 502 && body.ok === false, "booking delivery without a secret should fail closed");
    assert(calls.length === 0, "booking requests must not fall back to an unrelated Formspree inbox");
    delete process.env.POC_WEBHOOK_URL;
  });

  console.log(`Smoke tests passed (${results.length}):`);
  for (const name of results) console.log(`- ${name}`);
} catch (error) {
  console.error(error.message || error);
  process.exitCode = 1;
} finally {
  globalThis.fetch = originalFetch;
}
