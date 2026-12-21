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
  return data;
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

  form.addEventListener("submit", async (event) => {
    if (!window.fetch) return;
    event.preventDefault();

    const honey = form.querySelector("[name=_gotcha], [name=website_confirm]");
    if (honey?.value) {
      setStatus(form, "ok", form.dataset.successMessage || "Thanks — your submission was received.");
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
        body: JSON.stringify(formPayload(form)),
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
