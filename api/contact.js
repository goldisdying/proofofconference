import {
  FORMSPREE_CONTACT,
  asString,
  deliverSubmission,
  finish,
  honeypotFilled,
  isTruthy,
  isValidEmail,
  methodNotAllowed,
  parseBody,
  publicFields,
  runNodeHandler,
  submittedTooFast,
} from "./_form-utils.js";

const SUCCESS_PATH = "/contact";
const ALLOWED_FIELDS = ["name", "email", "topic", "message", "bitcoin_related"];
const TOPICS = new Set([
  "General question",
  "Partnership / sponsorship",
  "Submit an event",
  "Media / press",
  "Technical issue",
  "Other",
]);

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

    const errors = validateContact(fields);
    if (errors.length) {
      return finish(request, {
        status: 400,
        body: { ok: false, error: errors[0], errors },
        successPath: SUCCESS_PATH,
        errorPath: SUCCESS_PATH,
      });
    }

    const clean = publicFields(fields, ALLOWED_FIELDS);
    clean.bitcoin_related = "yes";
    await deliverSubmission({
      type: "contact",
      fields: clean,
      formspreeUrl: FORMSPREE_CONTACT,
    });

    return finish(request, {
      status: 200,
      body: { ok: true, message: "Thanks — your message is on its way. We'll get back to you soon." },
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

function validateContact(fields) {
  const errors = [];
  const name = asString(fields.name);
  const email = asString(fields.email);
  const topic = asString(fields.topic);
  const message = asString(fields.message);

  if (!name) errors.push("Name is required.");
  if (!email) errors.push("Email is required.");
  else if (!isValidEmail(email)) errors.push("Enter a valid email address.");
  if (!topic) errors.push("Select a topic.");
  else if (!TOPICS.has(topic)) errors.push("Select a valid topic.");
  if (!message) errors.push("Message is required.");
  else if (message.length < 100) errors.push("Please include at least 100 characters in your message.");
  else if (message.length > 400) errors.push("Please keep your message to 400 characters or fewer.");
  if (!isTruthy(fields.bitcoin_related)) {
    errors.push("Confirm that this message is about Bitcoin conferences or Proof of Conference.");
  }
  return errors;
}
