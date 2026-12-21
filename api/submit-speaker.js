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
const PROFILE_REQUIRED = "Provide at least one: X or LinkedIn";
const ALLOWED_FIELDS = ["firstName", "lastName", "name", "x", "linkedin", "topics", "conferences", "email"];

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

    const { firstName, lastName, name } = speakerNameParts(fields);
    const profiles = speakerProfiles(fields);
    const clean = publicFields(
      { ...fields, firstName, lastName, name, x: profiles.x, linkedin: profiles.linkedin },
      ALLOWED_FIELDS,
    );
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

function speakerNameParts(fields) {
  const firstName = asString(fields.firstName);
  const lastName = asString(fields.lastName);
  const legacyName = asString(fields.name);
  const name = firstName || lastName ? `${firstName} ${lastName}`.trim() : legacyName;
  return { firstName, lastName, legacyName, name };
}

function speakerProfiles(fields) {
  const xInput = asString(fields.x || fields.x_handle);
  const linkedinInput = asString(fields.linkedin);
  const handle = xInput ? parseXHandle(xInput) : "";
  return {
    xInput,
    linkedinInput,
    x: handle ? `https://x.com/${handle}` : "",
    linkedin: linkedinInput ? parseLinkedIn(linkedinInput) : "",
  };
}

function parseLinkedIn(value) {
  const raw = asString(value);
  if (!raw) return "";
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : /^(?:www\.)?linkedin\.com\//i.test(raw)
      ? `https://${raw}`
      : "";
  if (!withProtocol) return "";
  try {
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    if (host !== "linkedin.com") return "";
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0]?.toLowerCase() !== "in" || !parts[1]) return "";
    const slug = decodeURIComponent(parts[1]);
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,100}$/.test(slug)) return "";
    return `https://www.linkedin.com/in/${slug}`;
  } catch {
    return "";
  }
}

function validateSubmitSpeaker(fields) {
  const errors = [];
  const { firstName, lastName, legacyName, name } = speakerNameParts(fields);
  const profiles = speakerProfiles(fields);
  const topics = asString(fields.topics);
  const conferences = asString(fields.conferences);
  const email = asString(fields.email);

  if (firstName || lastName || !legacyName) {
    if (!firstName) errors.push("First name is required.");
    else if (firstName.length > 60) errors.push("Keep your first name to 60 characters or fewer.");
    if (!lastName) errors.push("Last name is required.");
    else if (lastName.length > 60) errors.push("Keep your last name to 60 characters or fewer.");
  }
  if (name.length > 120) errors.push("Keep your name to 120 characters or fewer.");
  if (!profiles.xInput && !profiles.linkedinInput) errors.push(PROFILE_REQUIRED);
  else {
    if (profiles.xInput && !profiles.x) errors.push("Enter an X handle like @yourhandle or https://x.com/yourhandle.");
    if (profiles.linkedinInput && !profiles.linkedin) {
      errors.push("Enter a LinkedIn profile URL like https://www.linkedin.com/in/yourname.");
    }
  }
  if (!topics) errors.push("Tell us what you speak on.");
  else if (topics.length > 500) errors.push("Keep speaking topics to 500 characters or fewer.");
  if (!conferences) errors.push("List the Bitcoin conferences you have spoken at, including years.");
  else if (conferences.length > 2000) errors.push("Keep conference history to 2000 characters or fewer.");
  if (email && !isValidEmail(email)) errors.push("Enter a valid contact email address.");
  return errors;
}
