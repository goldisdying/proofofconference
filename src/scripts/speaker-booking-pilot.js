const STORAGE_KEY = "poc-speaker-booking-pilot:neil-jacobs";
const OWNER_DEVICE_KEY = "poc-speaker-owner-device:neil-jacobs";
const CLAIM_LABEL = "Claim this profile";
const OWNER_EDIT_LABEL = "Sign in to edit your profile";
const FEE_TYPES = new Set(["Set fee", "No", "Prefer not to say", "It depends"]);
const FORMAT_ORDER = ["Keynotes", "Panels", "Workshops", "Fireside chats"];
const TRAVEL_OPTIONS = ["Yes", "No", "It depends"];
const TRAVEL_MAIN_OPTIONS = ["All travel", "Yes", "No", "It depends"];
const DEFAULTS = {
  headline: "Bitcoin brand strategy, marketing, and conference growth",
  formats: ["Keynotes", "Panels", "Workshops"],
  travelCovered: "All travel",
  flightCovered: "Yes",
  hotelCovered: "Yes",
  travelBreakdown: false,
  feeType: "It depends",
  feeAmount: "",
  contactEmail: "neil@proofofconference.com",
  bio: "",
  missedPastConferences: "",
  openToModerating: false,
};

function keepsFeeAmount(feeType) {
  return feeType === "Set fee";
}

function feeDisplay(data) {
  if (data.feeType === "No") return "No speaking fee";
  if (data.feeType === "Prefer not to say") return "This information is not available";
  const amount = String(data.feeAmount || "").trim();
  if (data.feeType === "Set fee") return amount ? `Set fee · ${amount}` : "Set fee";
  if (data.feeType === "It depends") return "It depends";
  return data.feeType || "It depends";
}

function originalBio(root) {
  return String(root?.dataset.originalBio || "").trim();
}

function normalize(raw, fallbackBio = "") {
  const formats = Array.isArray(raw?.formats)
    ? FORMAT_ORDER.filter((format) => raw.formats.includes(format))
    : [...DEFAULTS.formats];
  const feeType = FEE_TYPES.has(raw?.feeType) ? raw.feeType : DEFAULTS.feeType;
  const bio = String(raw?.bio || fallbackBio || DEFAULTS.bio).trim() || fallbackBio;
  const travelCovered = TRAVEL_MAIN_OPTIONS.includes(raw?.travelCovered)
    ? raw.travelCovered
    : raw?.travelCovered === "Flight and hotel"
      ? "All travel"
      : TRAVEL_OPTIONS.includes(raw?.travelCovered)
        ? raw.travelCovered
        : DEFAULTS.travelCovered;
  const flightCovered = TRAVEL_OPTIONS.includes(raw?.flightCovered)
    ? raw.flightCovered
    : DEFAULTS.flightCovered;
  const hotelCovered = TRAVEL_OPTIONS.includes(raw?.hotelCovered)
    ? raw.hotelCovered
    : DEFAULTS.hotelCovered;
  const canBreakDown = travelCovered === "Yes" || travelCovered === "All travel";
  return {
    headline: String(raw?.headline || DEFAULTS.headline).trim() || DEFAULTS.headline,
    formats: formats.length ? formats : [...DEFAULTS.formats],
    travelCovered,
    flightCovered,
    hotelCovered,
    travelBreakdown: Boolean(raw?.travelBreakdown) && canBreakDown,
    feeType,
    feeAmount: keepsFeeAmount(feeType) ? String(raw?.feeAmount || "").trim() : "",
    contactEmail: String(raw?.contactEmail || DEFAULTS.contactEmail).trim() || DEFAULTS.contactEmail,
    bio,
    missedPastConferences: joinMissedConferences(splitMissedConferences(raw?.missedPastConferences)),
    openToModerating: asBoolean(raw?.openToModerating ?? raw?.open_to_moderating),
  };
}

function asBoolean(value) {
  if (typeof value === "boolean") return value;
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "true" || normalized === "yes" || normalized === "1" || normalized === "on";
}

function splitMissedConferences(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinMissedConferences(entries) {
  return splitMissedConferences(entries).join("\n");
}

function missedInputs(form) {
  return [...(form?.querySelectorAll("[data-claim-missed-input]") || [])];
}

function collectMissedConferences(form) {
  return joinMissedConferences(missedInputs(form).map((input) => input.value));
}

function createMissedRow({ removable = false } = {}) {
  const row = document.createElement("div");
  row.className = "speaker-claim-missed-row";
  row.dataset.claimMissedRow = "";

  const input = document.createElement("input");
  input.type = "text";
  input.name = "missedPastConferences";
  input.maxLength = 200;
  input.placeholder = "e.g., Bitcoin 2024 Nashville";
  input.dataset.claimMissedInput = "";
  input.setAttribute("aria-labelledby", "speaker-claim-missed-heading");

  row.append(input);

  if (removable) {
    const remove = document.createElement("button");
    remove.className = "speaker-claim-missed-remove";
    remove.type = "button";
    remove.dataset.claimMissedRemove = "";
    remove.setAttribute("aria-label", "Remove conference");
    remove.textContent = "×";
    row.append(remove);
  } else {
    const add = document.createElement("button");
    add.className = "speaker-claim-missed-add";
    add.type = "button";
    add.dataset.claimMissedAdd = "";
    add.setAttribute("aria-label", "Add another conference");
    add.textContent = "+";
    row.append(add);
  }

  return row;
}

function renderMissedRows(form, value) {
  const list = form?.querySelector("[data-claim-missed-list]");
  if (!list) return;
  const entries = splitMissedConferences(value);
  const rows = (entries.length ? entries : [""]).map((entry, index) => {
    const row = createMissedRow({ removable: index > 0 });
    const input = row.querySelector("[data-claim-missed-input]");
    if (input) input.value = entry;
    return row;
  });
  list.replaceChildren(...rows);
}

function addMissedRow(form) {
  const list = form?.querySelector("[data-claim-missed-list]");
  if (!list) return;
  const row = createMissedRow({ removable: true });
  list.append(row);
  row.querySelector("[data-claim-missed-input]")?.focus();
}

function removeMissedRow(form, button) {
  const row = button?.closest("[data-claim-missed-row]");
  const list = form?.querySelector("[data-claim-missed-list]");
  if (!row || !list) return;
  const rows = [...list.querySelectorAll("[data-claim-missed-row]")];
  if (rows.length <= 1) {
    const input = row.querySelector("[data-claim-missed-input]");
    if (input) input.value = "";
    return;
  }
  const fallback = row.previousElementSibling?.querySelector("[data-claim-missed-input]")
    || row.nextElementSibling?.querySelector("[data-claim-missed-input]");
  row.remove();
  fallback?.focus();
}

function loadPreview(fallbackBio) {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULTS, formats: [...DEFAULTS.formats], bio: fallbackBio };
    return normalize(JSON.parse(stored), fallbackBio);
  } catch {
    return { ...DEFAULTS, formats: [...DEFAULTS.formats], bio: fallbackBio };
  }
}

function savePreview(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function clearPreview() {
  localStorage.removeItem(STORAGE_KEY);
}

function setStatus(node, kind, message) {
  if (!node) return;
  node.hidden = !message;
  node.classList.toggle("ok", kind === "ok");
  node.classList.toggle("err", kind === "err");
  node.textContent = message || "";
}

function setBanner(root, kind, message) {
  const banner = root.querySelector("[data-claim-banner]");
  if (!banner) return;
  banner.hidden = !message;
  banner.classList.toggle("ok", kind === "ok");
  banner.classList.toggle("err", kind === "err");
  banner.textContent = message || "";
}

function sanitizeUsername(value) {
  const username = String(value || "").replace(/^@/, "").trim();
  return /^[A-Za-z0-9_]{1,15}$/.test(username) ? username : "";
}

function sanitizeIdentity(value) {
  const identity = String(value || "").replace(/^@/, "").trim();
  if (!identity || identity.length > 80) return "";
  if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(identity)) return identity;
  if (/^[A-Za-z0-9_. -]{1,80}$/.test(identity)) return identity;
  return "";
}

function providerLabel(provider) {
  if (provider === "linkedin") return "LinkedIn";
  if (provider === "google") return "Google";
  if (provider === "github") return "GitHub";
  return "X";
}

function renderCard(root, data, isPreview, fallbackBio) {
  const headline = root.querySelector("[data-booking-headline]");
  const headlineField = root.querySelector("[data-booking-headline-field]");
  const formats = root.querySelector("[data-booking-formats]");
  const moderating = root.querySelector("[data-booking-moderating]");
  const travel = root.querySelector("[data-booking-travel]");
  const travelDetail = root.querySelector("[data-booking-travel-detail]");
  const fee = root.querySelector("[data-booking-fee]");
  const reset = document.querySelector("[data-speaker-claim-pilot] [data-booking-reset]")
    || root.querySelector("[data-booking-reset]");
  const review = document.querySelector("[data-speaker-claim-pilot] [data-booking-review]")
    || root.querySelector("[data-booking-review]");
  const bioNode = document.querySelector(".speaker-profile-bio");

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
  if (moderating) moderating.hidden = !data.openToModerating;
  if (travel) {
    travel.textContent = data.travelCovered;
    travel.dataset.value = data.travelCovered;
  }
  if (travelDetail) {
    const showDetail = Boolean(data.travelBreakdown);
    travelDetail.hidden = !showDetail;
    travelDetail.textContent = showDetail
      ? `Flight: ${data.flightCovered} · Hotel: ${data.hotelCovered}`
      : "";
  }
  if (fee) fee.textContent = feeDisplay(data);
  if (bioNode) bioNode.textContent = isPreview ? data.bio : fallbackBio;
  if (review) review.hidden = !(isPreview && data.missedPastConferences);
  if (reset) reset.hidden = !isPreview;
}

function fillForm(form, data) {
  const headline = form.querySelector("[data-claim-headline]");
  const email = form.querySelector("[data-claim-email]");
  const feeType = form.querySelector("[data-claim-fee-type]");
  const travel = form.querySelector("[data-claim-travel]");
  const flight = form.querySelector("[data-claim-flight]");
  const hotel = form.querySelector("[data-claim-hotel]");
  const breakdown = form.querySelector("[data-claim-travel-breakdown]");
  const feeAmount = form.querySelector("[data-claim-fee-amount]");
  const bio = form.querySelector("[data-claim-bio]");
  const moderating = form.querySelector("[data-claim-moderating]");
  const review = form.querySelector("[data-claim-review]");
  if (headline) headline.value = data.headline;
  if (email) email.value = data.contactEmail;
  if (feeType) feeType.value = data.feeType;
  if (travel) travel.value = data.travelCovered;
  if (flight) flight.value = data.flightCovered;
  if (hotel) hotel.value = data.hotelCovered;
  if (breakdown) breakdown.open = Boolean(data.travelBreakdown);
  syncTravelBreakdown(form);
  if (feeAmount) feeAmount.value = data.feeAmount || "";
  if (bio) bio.value = data.bio || "";
  renderMissedRows(form, data.missedPastConferences || "");
  if (moderating) moderating.checked = Boolean(data.openToModerating);
  if (review) review.hidden = !data.missedPastConferences;
  for (const box of form.querySelectorAll('input[name="formats"]')) {
    box.checked = data.formats.includes(box.value);
  }
  syncFeeFields(form);
}

function readForm(form, fallbackBio) {
  const formats = [...form.querySelectorAll('input[name="formats"]:checked')].map((input) => input.value);
  return normalize({
    headline: form.querySelector("[data-claim-headline]")?.value,
    formats,
    travelCovered: form.querySelector("[data-claim-travel]")?.value,
    flightCovered: form.querySelector("[data-claim-flight]")?.value,
    hotelCovered: form.querySelector("[data-claim-hotel]")?.value,
    travelBreakdown: Boolean(form.querySelector("[data-claim-travel-breakdown]")?.open),
    feeType: form.querySelector("[data-claim-fee-type]")?.value,
    feeAmount: form.querySelector("[data-claim-fee-amount]")?.value,
    contactEmail: form.querySelector("[data-claim-email]")?.value,
    bio: form.querySelector("[data-claim-bio]")?.value,
    missedPastConferences: collectMissedConferences(form),
    openToModerating: Boolean(form.querySelector("[data-claim-moderating]")?.checked),
  }, fallbackBio);
}

function syncTravelBreakdown(form) {
  const travel = form.querySelector("[data-claim-travel]")?.value;
  const breakdown = form.querySelector("[data-claim-travel-breakdown]");
  if (!breakdown) return;
  const show = travel === "Yes" || travel === "All travel";
  breakdown.hidden = !show;
  if (!show) breakdown.open = false;
}

function syncFeeFields(form) {
  const feeType = form.querySelector("[data-claim-fee-type]")?.value;
  const wrap = form.querySelector("[data-claim-fee-amount-wrap]");
  const amount = form.querySelector("[data-claim-fee-amount]");
  const note = form.querySelector("[data-claim-fee-note]");
  const showAmount = keepsFeeAmount(feeType);
  const showNote = feeType === "Prefer not to say";
  if (wrap) wrap.hidden = !showAmount;
  if (amount) {
    amount.disabled = !showAmount;
    if (!showAmount) amount.value = "";
  }
  if (note) note.hidden = !showNote;
}

function hasOwnerDeviceFlag() {
  try {
    return localStorage.getItem(OWNER_DEVICE_KEY) === "1";
  } catch {
    return false;
  }
}

function setOwnerDeviceFlag() {
  try {
    localStorage.setItem(OWNER_DEVICE_KEY, "1");
  } catch {
    // Ignore private-mode storage failures; the live session still gates editing.
  }
}

function clearOwnerDeviceFlag() {
  try {
    localStorage.removeItem(OWNER_DEVICE_KEY);
  } catch {
    // Ignore storage failures on sign-out.
  }
}

function setVerifiedUi(root, verified, ownerDevice = hasOwnerDeviceFlag()) {
  const claimBtn = root.querySelector("[data-claim-open]");
  const label = claimBtn?.querySelector(".speaker-claim-beam-label");
  const note = root.querySelector("[data-claim-note]");
  const verifiedBox = root.querySelector("[data-claim-verified]");
  const ownerShortcut = Boolean(verified || ownerDevice);
  if (claimBtn) claimBtn.hidden = false;
  if (label) label.textContent = ownerShortcut ? OWNER_EDIT_LABEL : CLAIM_LABEL;
  if (note) note.hidden = ownerShortcut;
  if (verifiedBox) verifiedBox.hidden = !verified;
}

function bookingPayload(form) {
  const data = {};
  for (const [key, value] of new FormData(form).entries()) {
    data[key] = typeof value === "string" ? value : "";
  }
  return data;
}

function markBookingLoaded(form) {
  const loadedAt = form?.querySelector("[data-booking-loaded-at], [name=_loadedAt]");
  if (loadedAt) loadedAt.value = String(Date.now());
}

function stripClaimQueryParams() {
  const url = new URL(window.location.href);
  const hadClaimParams =
    url.searchParams.has("claim") || url.searchParams.has("x_user") || url.searchParams.has("provider");
  if (!hadClaimParams) return;
  url.searchParams.delete("claim");
  url.searchParams.delete("x_user");
  url.searchParams.delete("provider");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function closeDialogElement(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === "function" && dialog.open) dialog.close();
  else dialog.removeAttribute("open");
}

function resetDialogScroll(dialog) {
  if (!dialog) return;
  dialog.scrollTop = 0;
  const scroller = dialog.querySelector("[data-claim-scroll]");
  if (scroller) scroller.scrollTop = 0;
}

function openDialogElement(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  resetDialogScroll(dialog);
  requestAnimationFrame(() => resetDialogScroll(dialog));
}

function focusWithoutScroll(node) {
  node?.focus?.({ preventScroll: true });
}

export function bindSpeakerBookingPilot() {
  const root = document.querySelector("[data-speaker-booking-pilot]");
  const claimRoot = document.querySelector("[data-speaker-claim-pilot]");
  const dialog = document.querySelector("[data-claim-dialog]");
  const chooser = document.querySelector("[data-claim-chooser]");
  const bookingDialog = document.querySelector("[data-booking-dialog]");
  if (!root || !claimRoot || !dialog || !chooser || !bookingDialog || root.dataset.bound === "true") return;
  root.dataset.bound = "true";

  const form = dialog.querySelector("[data-claim-form]");
  const bookingForm = bookingDialog.querySelector("[data-booking-form]");
  const openBtn = claimRoot.querySelector("[data-claim-open]");
  const bookingOpenBtn = root.querySelector("[data-booking-open]");
  const bookingCloseBtn = bookingDialog.querySelector("[data-booking-close]");
  const closeBtn = dialog.querySelector("[data-claim-close]");
  const chooserCloseBtn = chooser.querySelector("[data-chooser-close]");
  const signOutBtn = claimRoot.querySelector("[data-claim-signout]");
  const retryBtn = claimRoot.querySelector("[data-claim-retry]");
  const resetBtn = claimRoot.querySelector("[data-booking-reset]");
  const expectedHandle = String(claimRoot.dataset.xHandle || root.dataset.xHandle || "NeilJacobs").replace(/^@/, "");
  const fallbackBio = originalBio(root);
  let preview = loadPreview(fallbackBio);
  let usingPreview = Boolean(localStorage.getItem(STORAGE_KEY));
  let verified = false;
  let ownerDevice = hasOwnerDeviceFlag();

  renderCard(root, preview, usingPreview, fallbackBio);
  if (form) fillForm(form, preview);
  markBookingLoaded(bookingForm);
  setVerifiedUi(claimRoot, verified, ownerDevice);

  function openEditor() {
    if (!verified) return;
    setStatus(dialog.querySelector("[data-claim-status]"), "", "");
    if (form) {
      fillForm(form, preview);
      syncFeeFields(form);
    }
    openDialogElement(dialog);
    resetDialogScroll(dialog);
    focusWithoutScroll(form?.querySelector("[data-claim-headline]"));
    requestAnimationFrame(() => resetDialogScroll(dialog));
  }

  function closeDialog() {
    closeDialogElement(dialog);
    openBtn?.focus();
  }

  function openChooser() {
    if (verified) {
      openEditor();
      return;
    }
    openDialogElement(chooser);
    resetDialogScroll(chooser);
    focusWithoutScroll(chooser.querySelector(".speaker-claim-oauth-primary"));
    requestAnimationFrame(() => resetDialogScroll(chooser));
  }

  function closeChooser() {
    closeDialogElement(chooser);
    openBtn?.focus();
  }

  function closeBookingDialog() {
    closeDialogElement(bookingDialog);
    bookingOpenBtn?.focus();
  }

  function openBookingDialog() {
    setStatus(bookingDialog.querySelector("[data-booking-status]"), "", "");
    markBookingLoaded(bookingForm);
    openDialogElement(bookingDialog);
    resetDialogScroll(bookingDialog);
    focusWithoutScroll(bookingForm?.querySelector("[name=organizer_name]"));
    requestAnimationFrame(() => resetDialogScroll(bookingDialog));
  }

  function closePilotDialogs() {
    closeDialogElement(dialog);
    closeDialogElement(chooser);
    closeDialogElement(bookingDialog);
  }

  async function loadSession() {
    const params = new URLSearchParams(window.location.search);
    const claim = params.get("claim") || "";
    const queryUser = sanitizeIdentity(params.get("x_user")) || sanitizeUsername(params.get("x_user"));
    const provider = params.get("provider") || "";
    let session = { authenticated: false, matched: false, username: "", provider: "", oauthConfigured: false };
    try {
      const response = await fetch("/api/x-oauth-session", {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
      session = await response.json().catch(() => session);
    } catch {
      // Keep the public card usable if the session endpoint is unavailable.
    }

    verified = Boolean(session.matched);
    if (verified) {
      setOwnerDeviceFlag();
      ownerDevice = true;
    }
    setVerifiedUi(claimRoot, verified, ownerDevice);
    if (retryBtn) retryBtn.hidden = claim !== "mismatch";

    if (verified || claim === "verified") {
      if (verified) {
        const signedIn = session.provider && session.provider !== "x"
          ? session.username
          : `@${session.username || expectedHandle}`;
        setBanner(claimRoot, "ok", `Signed in as ${signedIn}. You can edit this profile.`);
        // Open once after a fresh OAuth redirect, then drop the query so Back/revisit cannot reopen it.
        if (claim === "verified") openEditor();
      } else {
        setBanner(claimRoot, "err", "Sign-in finished, but this browser is not verified as Neil Jacobs yet.");
      }
      stripClaimQueryParams();
      return;
    }

    if (claim === "mismatch") {
      const other = queryUser || sanitizeIdentity(session.username) || "another account";
      const usedProvider = provider || session.provider || "x";
      const accountLabel = usedProvider === "x" ? `@${other.replace(/^@/, "")}` : other;
      setBanner(
        claimRoot,
        "err",
        `The ${providerLabel(usedProvider)} account ${accountLabel} doesn't match Neil Jacobs (@NeilJacobs).`,
      );
      stripClaimQueryParams();
      return;
    }

    if (claim === "setup-needed") {
      const usedProvider = provider || "x";
      const envName =
        usedProvider === "linkedin"
          ? "LINKEDIN_OAUTH_CLIENT_ID"
          : usedProvider === "google"
            ? "GOOGLE_OAUTH_CLIENT_ID"
            : usedProvider === "github"
              ? "GITHUB_OAUTH_CLIENT_ID"
              : "X_OAUTH_CLIENT_ID";
      const callback =
        usedProvider === "x"
          ? "https://www.proofofconference.com/api/x-oauth-callback"
          : "https://www.proofofconference.com/api/oauth-callback";
      setBanner(
        claimRoot,
        "err",
        `${providerLabel(usedProvider)} OAuth sign-in is wired up and waiting for the OAuth app credentials (${envName}) in Vercel. Callback URL: ${callback}`,
      );
      stripClaimQueryParams();
      return;
    }

    if (claim === "cancelled") {
      setBanner(claimRoot, "err", "Sign-in was cancelled. Claim this profile again when you are ready.");
      stripClaimQueryParams();
      return;
    }

    if (claim === "error") {
      setBanner(claimRoot, "err", "Sign-in could not be completed. Please try again.");
      stripClaimQueryParams();
    }
  }

  openBtn?.addEventListener("click", openChooser);
  retryBtn?.addEventListener("click", openChooser);
  bookingOpenBtn?.addEventListener("click", openBookingDialog);
  bookingCloseBtn?.addEventListener("click", closeBookingDialog);
  closeBtn?.addEventListener("click", closeDialog);
  chooserCloseBtn?.addEventListener("click", closeChooser);
  bookingDialog.addEventListener("click", (event) => {
    if (event.target === bookingDialog) closeBookingDialog();
  });
  bookingDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeBookingDialog();
  });
  chooser.addEventListener("click", (event) => {
    if (event.target === chooser) closeChooser();
  });
  chooser.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeChooser();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog();
  });

  signOutBtn?.addEventListener("click", async () => {
    try {
      await fetch("/api/x-oauth-logout", {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
    } catch {
      // Reload anyway so the public claim CTA returns.
    }
    clearOwnerDeviceFlag();
    window.location.assign("/speakers/neil-jacobs.html");
  });

  form?.querySelector("[data-claim-fee-type]")?.addEventListener("change", () => syncFeeFields(form));
  form?.querySelector("[data-claim-fee-type]")?.addEventListener("input", () => syncFeeFields(form));
  form?.querySelector("[data-claim-travel]")?.addEventListener("change", () => syncTravelBreakdown(form));
  form?.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const add = target?.closest("[data-claim-missed-add]");
    if (add) {
      event.preventDefault();
      addMissedRow(form);
      return;
    }
    const remove = target?.closest("[data-claim-missed-remove]");
    if (remove) {
      event.preventDefault();
      removeMissedRow(form, remove);
    }
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = dialog.querySelector("[data-claim-status]");
    const submit = form.querySelector("[data-claim-submit]");
    const honey = form.querySelector("[name=_gotcha]");
    if (honey?.value) {
      closeDialog();
      return;
    }
    if (!verified) {
      setStatus(status, "err", "Sign in as Neil Jacobs before saving.");
      return;
    }

    const data = readForm(form, fallbackBio);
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
    if (!data.bio) {
      setStatus(status, "err", "Add a short bio.");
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
      headline: data.headline,
      formats: data.formats,
      travelCovered: data.travelCovered,
      flightCovered: data.flightCovered,
      hotelCovered: data.hotelCovered,
      travelBreakdown: data.travelBreakdown,
      feeType: data.feeType,
      feeAmount: data.feeAmount,
      contactEmail: data.contactEmail,
      bio: data.bio,
      missedPastConferences: data.missedPastConferences,
      open_to_moderating: Boolean(data.openToModerating),
    };

    try {
      const response = await fetch("/api/speaker-claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) {
        throw new Error(result.error || "Please check the form and try again.");
      }
    } catch (error) {
      setStatus(status, "err", error.message || "Something went wrong. Please try again.");
      if (submit) {
        submit.disabled = false;
        submit.textContent = "Save booking details";
      }
      return;
    }

    preview = data;
    usingPreview = true;
    savePreview(preview);
    renderCard(root, preview, true, fallbackBio);
    const review = form.querySelector("[data-claim-review]");
    if (review) review.hidden = !data.missedPastConferences;
    const confirmation = data.missedPastConferences
      ? "Saved. Bio preview updated. Past conferences we missed: Submitted for review."
      : "Booking details saved. Your public card is updated.";
    setStatus(status, "ok", confirmation);
    if (submit) {
      submit.disabled = false;
      submit.textContent = "Save booking details";
    }
    closeDialog();
  });

  bookingForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = bookingDialog.querySelector("[data-booking-status]");
    const submit = bookingForm.querySelector("[data-booking-submit]");
    const honey = bookingForm.querySelector("[name=_gotcha], [name=website_confirm]");
    if (honey?.value) {
      setStatus(status, "ok", "Thanks — your booking request was sent. Neil will follow up by email.");
      return;
    }

    const payload = bookingPayload(bookingForm);
    if (!String(payload.organizer_name || "").trim()) {
      setStatus(status, "err", "Organizer's name is required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(payload.organizer_email || "").trim())) {
      setStatus(status, "err", "Enter a valid organizer email address.");
      return;
    }
    if (!String(payload.event_name || "").trim()) {
      setStatus(status, "err", "Event name is required.");
      return;
    }
    if (!String(payload.event_date || "").trim()) {
      setStatus(status, "err", "Event date is required.");
      return;
    }
    if (!String(payload.message || "").trim()) {
      setStatus(status, "err", "Message is required.");
      return;
    }

    if (submit) {
      submit.disabled = true;
      submit.textContent = "Sending…";
    }
    setStatus(status, "", "");

    try {
      const response = await fetch("/api/booking-request", {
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
      const speakerSlug = bookingForm.querySelector("[name=speaker_slug]")?.value || "neil-jacobs";
      const speakerName = bookingForm.querySelector("[name=speaker_name]")?.value || "Neil Jacobs";
      bookingForm.reset();
      const slugField = bookingForm.querySelector("[name=speaker_slug]");
      const nameField = bookingForm.querySelector("[name=speaker_name]");
      if (slugField) slugField.value = speakerSlug;
      if (nameField) nameField.value = speakerName;
      markBookingLoaded(bookingForm);
      setStatus(
        status,
        "ok",
        result.message || "Thanks — your booking request was sent. Neil will follow up by email.",
      );
    } catch (error) {
      setStatus(status, "err", error.message || "Something went wrong. Please try again.");
    } finally {
      if (submit) {
        submit.disabled = false;
        submit.textContent = "Send booking request";
      }
    }
  });

  resetBtn?.addEventListener("click", () => {
    clearPreview();
    preview = { ...DEFAULTS, formats: [...DEFAULTS.formats], bio: fallbackBio, missedPastConferences: "", openToModerating: false };
    usingPreview = false;
    renderCard(root, preview, false, fallbackBio);
    if (form) fillForm(form, preview);
  });

  window.addEventListener("pageshow", (event) => {
    // bfcache restores the previous DOM, including an open <dialog>. Keep it closed
    // unless the user clicks Edit your profile again.
    if (event.persisted) closePilotDialogs();
  });

  closePilotDialogs();
  loadSession();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindSpeakerBookingPilot);
} else {
  bindSpeakerBookingPilot();
}
