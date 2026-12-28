import {
  asString,
  honeypotFilled,
  isValidEmail,
  json,
  looksLikeAcademicSpam,
  methodNotAllowed,
  parseBody,
  publicFields,
  runNodeHandler,
  submittedTooFast,
} from "./_form-utils.js";
import {
  bookingSecret,
  buildResponseLinks,
  buildSpeakerEmailHtml,
  newRequestId,
} from "./_booking-response-utils.js";
import {
  GET as bookingResponseGet,
  HEAD as bookingResponseHead,
} from "./_booking-response.js";
import { SPEAKER_BOOKING_ENABLED } from "../src/lib/config.js";
import { configuredSpeakerBookingEmail, configuredSpeakerForwardEmail, normalizeEmail } from "./_x-oauth.js";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const claimedSpeakers = require("../src/data/claimed-speakers.json");

const PILOT_SLUG = "neil-jacobs";
const PILOT_PROFILES = {
  "neil-jacobs": "Neil Jacobs",
  "sharon-dow": "Sharon Dow",
  "vince-hodlflorida": "Vince (HODLFlorida)",
  "jeff-fischbach": "Jeff Fischbach",
};
const ALLOWED_FIELDS = [
  "speaker_slug",
  "speaker_name",
  "organizer_name",
  "organizer_email",
  "event_name",
  "event_date",
  "message",
];

function isBookingResponseRequest(request) {
  try {
    const url = new URL(request.url, "https://www.proofofconference.com");
    return url.pathname.replace(/\/$/, "").endsWith("/booking-response") || url.searchParams.has("token");
  } catch {
    return false;
  }
}

export async function GET(request) {
  if (request && isBookingResponseRequest(request)) return bookingResponseGet(request);
  return methodNotAllowed();
}

export async function HEAD(request) {
  if (request && isBookingResponseRequest(request)) return bookingResponseHead(request);
  return methodNotAllowed();
}

export async function POST(request) {
  if (!SPEAKER_BOOKING_ENABLED) {
    return json(503, {
      ok: false,
      error: "Direct speaker booking is coming soon for verified organizers.",
    });
  }
  try {
    const fields = normalizeBookingFields(await parseBody(request));

    if (honeypotFilled(fields) || submittedTooFast(fields)) {
      return json(200, { ok: true });
    }

    const errors = validateBookingRequest(fields);
    if (errors.length) {
      return json(400, { ok: false, error: errors[0], errors });
    }

    if (looksLikeAcademicSpam(fields)) {
      return json(400, {
        ok: false,
        error:
          "Please send booking requests for Bitcoin conferences only. Academic, IEEE, medical, and journal call-for-papers listings are not accepted.",
      });
    }

    const clean = publicFields(fields, ALLOWED_FIELDS);
    const speakerSlug = PILOT_PROFILES[clean.speaker_slug] ? clean.speaker_slug : PILOT_SLUG;
    clean.speaker_slug = speakerSlug;
    clean.speaker_name = PILOT_PROFILES[speakerSlug];
    await deliverBookingRequest(clean);

    return json(200, {
      ok: true,
      message: speakerSlug === PILOT_SLUG
        ? "Thanks — your booking request was sent. Neil will follow up by email."
        : "Thanks — your booking request was sent. The speaker will follow up by email.",
    });
  } catch (error) {
    const status = error.status || 500;
    return json(status, {
      ok: false,
      error: error.status ? error.message : "Something went wrong. Please try again.",
    });
  }
}

export default async function handler(req, res) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "POST") return POST(req);
    if (req.method === "HEAD") return HEAD(req);
    return GET(req);
  }
  const method = String(req.method || "GET").toUpperCase();
  const webHandler = method === "POST" ? POST : method === "HEAD" ? HEAD : GET;
  await runNodeHandler(req, res, webHandler);
}

function normalizeBookingFields(fields) {
  return {
    ...fields,
    speaker_slug: asString(fields.speaker_slug || fields.speakerSlug),
    speaker_name: asString(fields.speaker_name || fields.speakerName),
    organizer_name: asString(fields.organizer_name || fields.organizerName || fields.name),
    organizer_email: asString(fields.organizer_email || fields.organizerEmail || fields.email),
    event_name: asString(fields.event_name || fields.eventName),
    event_date: asString(fields.event_date || fields.eventDate),
    message: asString(fields.message),
  };
}

function validateBookingRequest(fields) {
  const errors = [];
  const slug = asString(fields.speaker_slug);
  const organizerName = asString(fields.organizer_name);
  const organizerEmail = asString(fields.organizer_email);
  const eventName = asString(fields.event_name);
  const eventDate = asString(fields.event_date);
  const message = asString(fields.message);

  if (slug && !PILOT_PROFILES[slug]) {
    errors.push("This booking pilot is limited to the Neil Jacobs profile.");
  }
  if (!organizerName) errors.push("Organizer's name is required.");
  else if (organizerName.length > 120) errors.push("Keep the organizer's name to 120 characters or fewer.");
  if (!organizerEmail) errors.push("Organizer's email is required.");
  else if (!isValidEmail(organizerEmail)) errors.push("Enter a valid organizer email address.");
  if (!eventName) errors.push("Event name is required.");
  else if (eventName.length > 200) errors.push("Keep the event name to 200 characters or fewer.");
  if (!eventDate) errors.push("Event date is required.");
  else if (!isIsoDate(eventDate)) errors.push("Event date must be a valid date.");
  if (!message) errors.push("Message is required.");
  else if (message.length > 2000) errors.push("Keep the message to 2000 characters or fewer.");
  return errors;
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function speakerBookingEmail(slug) {
  const claimed = claimedSpeakers?.[slug];
  return normalizeEmail(claimed?.bookingEmail);
}

async function deliverBookingRequest(fields) {
  const webhookUrl = process.env.POC_WEBHOOK_URL;
  const webhookSecret = process.env.POC_WEBHOOK_SECRET;
  if (!webhookUrl || !webhookSecret) {
    const error = new Error("The booking request could not be delivered. Please try again.");
    error.status = 502;
    throw error;
  }

  if (!bookingSecret()) {
    const error = new Error("The booking request could not be delivered. Please try again.");
    error.status = 502;
    throw error;
  }

  const submittedAt = new Date().toISOString();
  const requestId = newRequestId();
  const tokenFields = {
    requestId,
    speakerSlug: fields.speaker_slug,
    speakerName: fields.speaker_name,
    organizerName: fields.organizer_name,
    organizerEmail: fields.organizer_email,
    eventName: fields.event_name,
  };
  const responseLinks = buildResponseLinks(tokenFields);
  const speakerEmailHtml = buildSpeakerEmailHtml({
    ...tokenFields,
    eventDate: fields.event_date,
    message: fields.message,
    responseLinks,
  });
  const bookingEmail = speakerBookingEmail(fields.speaker_slug) || configuredSpeakerBookingEmail(fields.speaker_slug);
  const speakerEmail = bookingEmail || configuredSpeakerForwardEmail(fields.speaker_slug);
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${webhookSecret}`,
    },
    body: JSON.stringify({
      type: "booking_request",
      form_type: "booking_request",
      submittedAt,
      requestId,
      ...fields,
      ...(bookingEmail ? { bookingEmail } : {}),
      ...(speakerEmail ? { speakerEmail } : {}),
      response_links: responseLinks,
      speaker_email_html: speakerEmailHtml,
    }),
  });
  if (!response.ok) {
    const error = new Error("The booking request could not be delivered. Please try again.");
    error.status = 502;
    throw error;
  }
  return { delivered: "webhook", submittedAt };
}
