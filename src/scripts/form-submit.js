function setStatus(form, kind, message) {
  const status = form.querySelector("[data-form-status]");
  if (!status) return;
  status.hidden = !message;
  status.classList.toggle("ok", kind === "ok");
  status.classList.toggle("err", kind === "err");
  status.textContent = message || "";
}

function addPayloadValue(data, key, value) {
  if (Object.prototype.hasOwnProperty.call(data, key)) {
    if (!Array.isArray(data[key])) data[key] = [data[key]];
    data[key].push(value);
    return;
  }
  data[key] = value;
}

function formPayload(form) {
  const data = {};
  const formData = new FormData(form);
  for (const [key, value] of formData.entries()) {
    addPayloadValue(data, key, typeof value === "string" ? value : "");
  }
  if (Array.isArray(data.conferences)) {
    data.conferences = data.conferences.map((value) => value.trim()).filter(Boolean);
  } else if (typeof data.conferences === "string") {
    data.conferences = data.conferences.trim();
  }
  for (const checkbox of form.querySelectorAll('input[type="checkbox"]')) {
    if (!checkbox.name) continue;
    data[checkbox.name] = checkbox.checked ? checkbox.value || "yes" : "";
  }
  applySpeakerName(data, form);
  applySpeakerProfiles(data, form);
  return data;
}

function applySpeakerName(data, form) {
  const hasNameFields = Boolean(form?.querySelector('[name="firstName"], [name="lastName"]'));
  if (!hasNameFields) return;
  const firstName = typeof data.firstName === "string" ? data.firstName.trim() : "";
  const lastName = typeof data.lastName === "string" ? data.lastName.trim() : "";
  data.firstName = firstName;
  data.lastName = lastName;
  if (firstName && lastName) data.name = `${firstName} ${lastName}`.trim();
}

const PROFILE_REQUIRED = "Provide at least one: X or LinkedIn";

function cleanXProfile(value) {
  const raw = String(value || "").trim();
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
  const handle = candidate.replace(/^@+/, "").trim();
  return /^[A-Za-z0-9_]{1,15}$/.test(handle) ? `https://x.com/${handle}` : "";
}

function cleanLinkedInProfile(value) {
  const raw = String(value || "").trim();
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

function applySpeakerProfiles(data, form) {
  const xInput = form?.querySelector('[name="x"]');
  const linkedinInput = form?.querySelector('[name="linkedin"]');
  if (!xInput && !linkedinInput) return "";
  const x = typeof data.x === "string" ? data.x.trim() : "";
  const linkedin = typeof data.linkedin === "string" ? data.linkedin.trim() : "";
  if (!x && !linkedin) return PROFILE_REQUIRED;
  const cleanX = x ? cleanXProfile(x) : "";
  const cleanLinkedIn = linkedin ? cleanLinkedInProfile(linkedin) : "";
  if (x && !cleanX) return "Enter an X handle like @yourhandle or https://x.com/yourhandle.";
  if (linkedin && !cleanLinkedIn) return "Enter a LinkedIn profile URL like https://www.linkedin.com/in/yourname.";
  data.x = cleanX;
  data.linkedin = cleanLinkedIn;
  if (!data.x) delete data.x;
  if (!data.linkedin) delete data.linkedin;
  return "";
}

function setProfileHint(form, message) {
  const hint = form.querySelector("[data-profile-hint]");
  const xInput = form.querySelector('[name="x"]');
  const linkedinInput = form.querySelector('[name="linkedin"]');
  if (!hint) return;
  if (!hint.dataset.defaultText) hint.dataset.defaultText = hint.textContent || PROFILE_REQUIRED;
  const invalid = Boolean(message);
  hint.classList.toggle("is-error", invalid);
  hint.textContent = invalid ? message : hint.dataset.defaultText;
  const mark = (input, on) => {
    if (!input) return;
    if (on) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  };
  const bothEmpty = message === PROFILE_REQUIRED;
  mark(xInput, bothEmpty || (message && message.startsWith("Enter an X")));
  mark(linkedinInput, bothEmpty || (message && message.includes("LinkedIn")));
}

function applyQueryStatus(form) {
  const params = new URLSearchParams(window.location.search);
  if (params.get("submitted") === "1") {
    setStatus(form, "ok", form.dataset.successMessage || "Thanks — your submission was received.");
  } else if (params.get("error")) {
    setStatus(form, "err", params.get("error"));
  }
}

export function bindForm(form) {
  if (!form || form.dataset.bound === "true") return;
  form.dataset.bound = "true";

  const loadedAt = form.querySelector("[name=_loadedAt]");
  if (loadedAt) loadedAt.value = String(Date.now());

  applyQueryStatus(form);

  const button = form.querySelector('[type="submit"]');
  const idleLabel = button?.textContent || "Submit";
  const profileInputs = form.querySelectorAll('[name="x"], [name="linkedin"]');
  profileInputs.forEach((input) => {
    input.addEventListener("input", () => {
      const hint = form.querySelector("[data-profile-hint]");
      const status = form.querySelector("[data-form-status]");
      if (!hint?.classList.contains("is-error") && !status?.classList.contains("err")) return;
      const message = applySpeakerProfiles(formPayload(form), form);
      setProfileHint(form, message);
      const statusText = status?.textContent || "";
      const statusIsProfile = statusText === PROFILE_REQUIRED
        || statusText.startsWith("Enter an X")
        || statusText.includes("LinkedIn profile");
      if (!status?.classList.contains("err") || !statusIsProfile) return;
      setStatus(form, message ? "err" : "", message);
    });
  });

  form.addEventListener("submit", async (event) => {
    if (!window.fetch) return;
    event.preventDefault();

    const honey = form.querySelector("[name=_gotcha], [name=website_confirm]");
    if (honey?.value) {
      setStatus(form, "ok", form.dataset.successMessage || "Thanks — your submission was received.");
      return;
    }

    const submission = formPayload(form);
    if (form.querySelector('[name="firstName"], [name="lastName"]') && (!submission.firstName || !submission.lastName)) {
      setStatus(form, "err", !submission.firstName ? "First name is required." : "Last name is required.");
      form.querySelector(!submission.firstName ? '[name="firstName"]' : '[name="lastName"]')?.focus();
      return;
    }
    const profileMessage = applySpeakerProfiles(submission, form);
    setProfileHint(form, profileMessage);
    if (profileMessage) {
      setStatus(form, "err", profileMessage);
      const focusName = profileMessage.includes("LinkedIn") && submission.x ? "linkedin" : "x";
      form.querySelector(`[name="${focusName}"]`)?.focus();
      return;
    }

    setStatus(form, "", "");
    if (button) {
      button.disabled = true;
      button.textContent = form.dataset.loadingLabel || "Sending…";
    }

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(submission),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) {
        throw new Error(payload.error || "Please check the form and try again.");
      }
      form.reset();
      if (loadedAt) loadedAt.value = String(Date.now());
      setStatus(form, "ok", payload.message || form.dataset.successMessage || "Thanks — your submission was received.");
    } catch (error) {
      setStatus(form, "err", error.message || "Something went wrong. Please try again.");
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = idleLabel;
      }
    }
  });
}

export function bindPageForms() {
  document.querySelectorAll("form[data-api-form]").forEach(bindForm);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindPageForms);
} else {
  bindPageForms();
}
