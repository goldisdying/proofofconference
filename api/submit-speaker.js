import {
  asString,
  deliverSubmission,
  finish,
  honeypotFilled,
  isValidEmail,
  looksLikeAcademicSpam,
  methodNotAllowed,
  parseBody,
  parseXHandle,
  publicFields,
  runNodeHandler,
  submittedTooFast,
} from "./_form-utils.js";

const SUCCESS_PATH = "/submit-speaker/";
const ALLOWED_FIELDS = ["name", "x_handle", "topics", "conferences", "email"];

export async function GET() {
  return methodNotAllowed();
}

export async function POST(request) {
  try {
    const fields = await parseBody(request);
    fields.conferences = normalizeConferences(fields.conferences);

    if (honeypotFilled(fields) || submittedTooFast(fields)) {
      return finish(request, {
        status: 200,
        body: { ok: true },
        successPath: SUCCESS_PATH,
        errorPath: SUCCESS_PATH,
      });
    }

    const errors = validateSubmitSpeaker(fields);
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
            "Please submit Bitcoin conference speakers only. Academic, IEEE, medical, and journal call-for-papers listings are not accepted.",
        },
        successPath: SUCCESS_PATH,
        errorPath: SUCCESS_PATH,
      });
    }

    const handle = parseXHandle(fields.x_handle);
    const clean = publicFields(fields, ALLOWED_FIELDS);
    clean.x_handle = handle;
    clean.form_type = "submit_speaker";
    await deliverSubmission({
      type: "submit_speaker",
      fields: clean,
    });

    return finish(request, {
      status: 200,
      body: {
        ok: true,
        message: "Thanks — we received your speaker submission and will review it before adding anyone to the directory.",
      },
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

function normalizeConferences(value) {
  const items = Array.isArray(value)
    ? value.map(asString)
    : asString(value)
        .split(/\n+/)
        .map((item) => item.trim());
  return items.filter(Boolean).join("\n");
}

function validateSubmitSpeaker(fields) {
  const errors = [];
  const name = asString(fields.name);
  const handleInput = asString(fields.x_handle);
  const handle = parseXHandle(handleInput);
  const topics = asString(fields.topics);
  const conferences = asString(fields.conferences);
  const email = asString(fields.email);

  if (!name) errors.push("Your name is required.");
  else if (name.length > 120) errors.push("Keep your name to 120 characters or fewer.");
  if (!handleInput) errors.push("X handle is required.");
  else if (!handle) errors.push("Enter an X handle like @yourhandle or https://x.com/yourhandle.");
  if (!topics) errors.push("Tell us what you speak on.");
  else if (topics.length > 500) errors.push("Keep speaking topics to 500 characters or fewer.");
  if (!conferences) errors.push("List the Bitcoin conferences you have spoken at, including years.");
  else if (conferences.length > 2000) errors.push("Keep conference history to 2000 characters or fewer.");
  if (email && !isValidEmail(email)) errors.push("Enter a valid contact email address.");
  return errors;
}
