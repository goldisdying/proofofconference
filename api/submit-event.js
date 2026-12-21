import {
  FORMSPREE_SUBMIT_EVENT,
  asString,
  deliverSubmission,
  finish,
  honeypotFilled,
  isTruthy,
  isValidEmail,
  isValidHttpUrl,
  looksLikeAcademicSpam,
  methodNotAllowed,
  parseBody,
  publicFields,
  runNodeHandler,
  submittedTooFast,
} from "./_form-utils.js";

const SUCCESS_PATH = "/submit-event/";
const ALLOWED_FIELDS = [
  "event_name",
  "start_date",
  "end_date",
  "city",
  "country",
  "venue",
  "expected_attendance",
  "website",
  "contact_name",
  "email",
  "discount_code",
  "discount_value",
  "bitcoin_only",
  "agree_terms",
];
const ATTENDANCE = new Set(["Under 500", "500-1,000", "1,000-5,000", "5,000-10,000", "10,000+"]);

export async function GET() {
  return methodNotAllowed();
}

export async function POST(request) {
  try {
    const fields = await parseBody(request);

    if (honeypotFilled(fields) || submittedTooFast(fields)) {
      return finish(request, {
        status: 200,
        body: { ok: true },
        successPath: SUCCESS_PATH,
        errorPath: SUCCESS_PATH,
      });
    }

    const errors = validateSubmitEvent(fields);
    if (errors.length) {
      return finish(request, {
        status: 400,
        body: { ok: false, error: errors[0], errors },
        successPath: SUCCESS_PATH,
        errorPath: SUCCESS_PATH,
      });
    }

    if (looksLikeAcademicSpam(fields)) {
      return finish(request, {
        status: 400,
        body: {
          ok: false,
          error:
            "Please submit Bitcoin-focused conferences only. Academic, IEEE, medical, and journal call-for-papers listings are not accepted.",
        },
        successPath: SUCCESS_PATH,
        errorPath: SUCCESS_PATH,
      });
    }

    const clean = publicFields(fields, ALLOWED_FIELDS);
    clean.bitcoin_only = "yes";
    clean.agree_terms = "yes";
    await deliverSubmission({
      type: "submit_event",
      fields: clean,
      formspreeUrl: FORMSPREE_SUBMIT_EVENT,
    });

    return finish(request, {
      status: 200,
      body: { ok: true, message: "Thanks — we received your event submission and will review it shortly." },
      successPath: SUCCESS_PATH,
      errorPath: SUCCESS_PATH,
    });
  } catch (error) {
    const status = error.status || 500;
    return finish(request, {
      status,
      body: {
        ok: false,
        error: error.status ? error.message : "Something went wrong. Please try again.",
      },
      successPath: SUCCESS_PATH,
      errorPath: SUCCESS_PATH,
    });
  }
}

export default async function handler(req, res) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "POST") return POST(req);
    return GET();
  }
  const method = String(req.method || "GET").toUpperCase();
  await runNodeHandler(req, res, method === "POST" ? POST : GET);
}

function validateSubmitEvent(fields) {
  const errors = [];
  const eventName = asString(fields.event_name);
  const startDate = asString(fields.start_date);
  const endDate = asString(fields.end_date);
  const city = asString(fields.city);
  const country = asString(fields.country);
  const attendance = asString(fields.expected_attendance);
  const website = asString(fields.website);
  const contactName = asString(fields.contact_name);
  const email = asString(fields.email);

  if (!eventName) errors.push("Event name is required.");
  if (!startDate) errors.push("Start date is required.");
  else if (!isIsoDate(startDate)) errors.push("Start date must be a valid date.");
  if (!endDate) errors.push("End date is required.");
  else if (!isIsoDate(endDate)) errors.push("End date must be a valid date.");
  if (isIsoDate(startDate) && isIsoDate(endDate) && endDate < startDate) {
    errors.push("End date cannot be before the start date.");
  }
  if (!city) errors.push("City is required.");
  if (!country) errors.push("Country is required.");
  if (!attendance) errors.push("Expected attendance is required.");
  else if (!ATTENDANCE.has(attendance)) errors.push("Select a valid attendance size.");
  if (!website) errors.push("Event website is required.");
  else if (!isValidHttpUrl(website)) errors.push("Event website must be a valid http(s) URL.");
  if (!contactName) errors.push("Contact name is required.");
  if (!email) errors.push("Contact email is required.");
  else if (!isValidEmail(email)) errors.push("Enter a valid contact email address.");
  if (!isTruthy(fields.bitcoin_only)) {
    errors.push("Confirm that this is a Bitcoin-focused event.");
  }
  if (!isTruthy(fields.agree_terms)) {
    errors.push("Agree to the terms to submit this event.");
  }
  return errors;
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
