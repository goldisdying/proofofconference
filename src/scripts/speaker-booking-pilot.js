const STORAGE_KEY = "poc-speaker-booking-pilot:neil-jacobs";
const FEE_TYPES = new Set(["Set fee", "Prefer not to say", "It depends"]);
const FORMAT_ORDER = ["Keynotes", "Panels", "Workshops"];
const DEFAULTS = {
  headline: "Bitcoin brand strategy, marketing, and conference growth",
  formats: ["Keynotes", "Panels", "Workshops"],
  travelCovered: "Yes",
  feeType: "It depends",
  feeAmount: "",
  contactEmail: "neil@proofofconference.com",
};

function feeDisplay(data) {
  if (data.feeType === "Prefer not to say") return "This information is not available";
  const amount = String(data.feeAmount || "").trim();
  if (data.feeType === "Set fee") return amount ? `Set fee · ${amount}` : "Set fee";
  if (data.feeType === "It depends") return amount ? `It depends · ${amount}` : "It depends";
  return data.feeType || "It depends";
}

function normalize(raw) {
  const formats = Array.isArray(raw?.formats)
    ? FORMAT_ORDER.filter((format) => raw.formats.includes(format))
    : [...DEFAULTS.formats];
  const feeType = FEE_TYPES.has(raw?.feeType) ? raw.feeType : DEFAULTS.feeType;
  return {
    headline: String(raw?.headline || DEFAULTS.headline).trim() || DEFAULTS.headline,
    formats: formats.length ? formats : [...DEFAULTS.formats],
    travelCovered: raw?.travelCovered === "No" ? "No" : "Yes",
    feeType,
    feeAmount: feeType === "Prefer not to say" ? "" : String(raw?.feeAmount || "").trim(),
    contactEmail: String(raw?.contactEmail || DEFAULTS.contactEmail).trim() || DEFAULTS.contactEmail,
  };
}

function loadPreview() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULTS, formats: [...DEFAULTS.formats] };
    return normalize(JSON.parse(stored));
  } catch {
    return { ...DEFAULTS, formats: [...DEFAULTS.formats] };
  }
}

function savePreview(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function clearPreview() {
  localStorage.removeItem(STORAGE_KEY);
}

function makeCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
  return `POC-${suffix}`;
}

function setStatus(node, kind, message) {
  if (!node) return;
  node.hidden = !message;
  node.classList.toggle("ok", kind === "ok");
  node.classList.toggle("err", kind === "err");
  node.textContent = message || "";
}

function renderCard(root, data, isPreview) {
  const headline = root.querySelector("[data-booking-headline]");
  const headlineField = root.querySelector("[data-booking-headline-field]");
  const formats = root.querySelector("[data-booking-formats]");
  const travel = root.querySelector("[data-booking-travel]");
  const fee = root.querySelector("[data-booking-fee]");
  const email = root.querySelector("[data-booking-email]");
  const reset = root.querySelector("[data-booking-reset]");

  if (headline) headline.textContent = data.headline;
  if (headlineField) headlineField.textContent = data.headline;
  if (formats) {
    formats.replaceChildren(
      ...data.formats.map((format) => {
        const item = document.createElement("li");
        item.className = "pill";
        item.textContent = format;
        return item;
      }),
    );
  }
  if (travel) {
    travel.textContent = data.travelCovered;
    travel.dataset.value = data.travelCovered;
  }
  if (fee) fee.textContent = feeDisplay(data);
  if (email) {
    email.textContent = data.contactEmail;
    email.setAttribute("href", `mailto:${data.contactEmail}`);
  }
  if (reset) reset.hidden = !isPreview;
}

function fillForm(form, data) {
  const headline = form.querySelector("[data-claim-headline]");
  const email = form.querySelector("[data-claim-email]");
  const feeType = form.querySelector("[data-claim-fee-type]");
  const feeAmount = form.querySelector("[data-claim-fee-amount]");
  if (headline) headline.value = data.headline;
  if (email) email.value = data.contactEmail;
  if (feeType) feeType.value = data.feeType;
  if (feeAmount) feeAmount.value = data.feeAmount || "";
  for (const box of form.querySelectorAll('input[name="formats"]')) {
    box.checked = data.formats.includes(box.value);
  }
  for (const radio of form.querySelectorAll('input[name="travelCovered"]')) {
    radio.checked = radio.value === data.travelCovered;
  }
  syncFeeFields(form);
}

function readForm(form) {
  const formats = [...form.querySelectorAll('input[name="formats"]:checked')].map((input) => input.value);
  return normalize({
    headline: form.querySelector("[data-claim-headline]")?.value,
    formats,
    travelCovered: form.querySelector('input[name="travelCovered"]:checked')?.value,
    feeType: form.querySelector("[data-claim-fee-type]")?.value,
    feeAmount: form.querySelector("[data-claim-fee-amount]")?.value,
    contactEmail: form.querySelector("[data-claim-email]")?.value,
  });
}

function syncFeeFields(form) {
  const feeType = form.querySelector("[data-claim-fee-type]")?.value;
  const wrap = form.querySelector("[data-claim-fee-amount-wrap]");
  const note = form.querySelector("[data-claim-fee-note]");
  const hidden = feeType === "Prefer not to say";
  if (wrap) wrap.hidden = hidden;
  if (note) note.hidden = !hidden;
}

function showStep(dialog, step) {
  const first = dialog.querySelector('[data-claim-step="1"]');
  const second = dialog.querySelector('[data-claim-step="2"]');
  if (first) first.hidden = step !== 1;
  if (second) second.hidden = step !== 2;
}

export function bindSpeakerBookingPilot() {
  const root = document.querySelector("[data-speaker-booking-pilot]");
  const dialog = document.querySelector("[data-claim-dialog]");
  if (!root || !dialog || root.dataset.bound === "true") return;
  root.dataset.bound = "true";

  const form = dialog.querySelector("[data-claim-form]");
  const openBtn = root.querySelector("[data-claim-open]");
  const closeBtn = dialog.querySelector("[data-claim-close]");
  const continueBtn = dialog.querySelector("[data-claim-continue]");
  const backBtn = dialog.querySelector("[data-claim-back]");
  const copyBtn = dialog.querySelector("[data-claim-copy]");
  const resetBtn = root.querySelector("[data-booking-reset]");
  const codeNode = dialog.querySelector("[data-claim-code]");
  const handleInput = dialog.querySelector("[data-claim-handle]");
  const expectedHandle = String(root.dataset.xHandle || "NeilJacobs").replace(/^@/, "");
  let preview = loadPreview();
  let usingPreview = Boolean(localStorage.getItem(STORAGE_KEY));
  let verificationCode = makeCode();

  renderCard(root, preview, usingPreview);
  if (form) fillForm(form, preview);

  function openDialog() {
    verificationCode = makeCode();
    if (codeNode) codeNode.textContent = verificationCode;
    if (handleInput) handleInput.value = `@${expectedHandle}`;
    showStep(dialog, 1);
    setStatus(dialog.querySelector("[data-claim-step1-status]"), "", "");
    setStatus(dialog.querySelector("[data-claim-status]"), "", "");
    if (form) fillForm(form, preview);
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    handleInput?.focus();
  }

  function closeDialog() {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
    openBtn?.focus();
  }

  openBtn?.addEventListener("click", openDialog);
  closeBtn?.addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog();
  });

  copyBtn?.addEventListener("click", async () => {
    const code = codeNode?.textContent || verificationCode;
    try {
      await navigator.clipboard.writeText(code);
      copyBtn.textContent = "Copied";
      setTimeout(() => {
        copyBtn.textContent = "Copy";
      }, 1600);
    } catch {
      copyBtn.textContent = "Copy failed";
    }
  });

  continueBtn?.addEventListener("click", () => {
    const typed = String(handleInput?.value || "").replace(/^@/, "").trim();
    const status = dialog.querySelector("[data-claim-step1-status]");
    if (typed.toLowerCase() !== expectedHandle.toLowerCase()) {
      setStatus(status, "err", `Use the matched X handle @${expectedHandle} to continue.`);
      handleInput?.focus();
      return;
    }
    setStatus(status, "", "");
    showStep(dialog, 2);
    form?.querySelector("[data-claim-headline]")?.focus();
  });

  backBtn?.addEventListener("click", () => {
    showStep(dialog, 1);
    handleInput?.focus();
  });

  form?.querySelector("[data-claim-fee-type]")?.addEventListener("change", () => syncFeeFields(form));

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = dialog.querySelector("[data-claim-status]");
    const submit = form.querySelector("[data-claim-submit]");
    const honey = form.querySelector("[name=_gotcha]");
    if (honey?.value) {
      closeDialog();
      return;
    }

    const data = readForm(form);
    if (!data.headline) {
      setStatus(status, "err", "Add a short speaking headline.");
      return;
    }
    if (!form.querySelectorAll('input[name="formats"]:checked').length) {
      setStatus(status, "err", "Select at least one speaking format.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) {
      setStatus(status, "err", "Enter a valid booking contact email.");
      return;
    }

    if (submit) {
      submit.disabled = true;
      submit.textContent = "Saving…";
    }
    setStatus(status, "", "");

    const payload = {
      speakerSlug: root.dataset.speakerSlug || "neil-jacobs",
      xHandle: expectedHandle,
      verificationCode,
      headline: data.headline,
      formats: data.formats,
      travelCovered: data.travelCovered,
      feeType: data.feeType,
      feeAmount: data.feeAmount,
      contactEmail: data.contactEmail,
    };

    try {
      const response = await fetch("/api/speaker-claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) {
        throw new Error(result.error || "Please check the form and try again.");
      }
    } catch (error) {
      const localPreview = location.hostname === "localhost" || location.hostname === "127.0.0.1";
      if (!localPreview) {
        setStatus(status, "err", error.message || "Something went wrong. Please try again.");
        if (submit) {
          submit.disabled = false;
          submit.textContent = "Save booking details";
        }
        return;
      }
    }

    preview = data;
    usingPreview = true;
    savePreview(preview);
    renderCard(root, preview, true);
    setStatus(status, "ok", "Booking details saved. Your public card is updated.");
    if (submit) {
      submit.disabled = false;
      submit.textContent = "Save booking details";
    }
    closeDialog();
  });

  resetBtn?.addEventListener("click", () => {
    clearPreview();
    preview = { ...DEFAULTS, formats: [...DEFAULTS.formats] };
    usingPreview = false;
    renderCard(root, preview, false);
    if (form) fillForm(form, preview);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindSpeakerBookingPilot);
} else {
  bindSpeakerBookingPilot();
}
