const UNLOCK_KEY = "poc-promo-unlock";
const SUBSCRIBER_KEY = "poc-newsletter-subscriber";
const PENDING_KEY = "poc-newsletter-pending";
const POPUP_KEY = "poc-newsletter-popup";
const POPUP_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const KIT_INLINE_ACTION = "https://app.kit.com/forms/8960292/subscriptions";
const KIT_POPUP_ACTION = "https://app.kit.com/forms/9003632/subscriptions";
const PENDING_MESSAGE = "Check your inbox and click the confirmation link to unlock all codes.";
const UNLOCK_TOAST = "You're in. All discount codes are unlocked.";
const TOAST_MS = 4200;

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode can block storage; the current page can still unlock.
  }
}

function isUnlocked() {
  return storageGet(UNLOCK_KEY) === "1";
}

function hasPendingConfirm() {
  return storageGet(PENDING_KEY) === "1" || storageGet(SUBSCRIBER_KEY) === "1";
}

function markUnlocked() {
  storageSet(UNLOCK_KEY, "1");
  storageSet(SUBSCRIBER_KEY, "1");
  storageSet(PENDING_KEY, "0");
  document.documentElement.classList.add("poc-promos-unlocked");
}

function markPendingConfirm() {
  storageSet(PENDING_KEY, "1");
  storageSet(SUBSCRIBER_KEY, "1");
  rememberPopup();
}

function popupState() {
  try {
    return JSON.parse(storageGet(POPUP_KEY) || "null");
  } catch {
    return null;
  }
}

function popupBlocked() {
  if (isUnlocked() || hasPendingConfirm()) return true;
  const state = popupState();
  if (!state?.at) return false;
  return Date.now() - Number(state.at) < POPUP_TTL_MS;
}

function rememberPopup() {
  storageSet(POPUP_KEY, JSON.stringify({ at: Date.now() }));
}

function gatedMap() {
  const node = document.getElementById("poc-gated-promos");
  if (!node?.textContent) return {};
  try {
    return JSON.parse(node.textContent);
  } catch {
    return {};
  }
}

function percentText(percent) {
  return typeof percent === "number" && Number.isFinite(percent) ? percent : null;
}

function revealNode(slot, promo) {
  const view = slot.dataset.gatedView;
  const code = promo.code;
  const percent = percentText(promo.percent ?? Number(slot.dataset.gatedPercent));
  const name = promo.name || slot.dataset.gatedName || "Conference";
  const copyBtn = (className, label) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.dataset.copy = code;
    btn.dataset.copied = `Copied ${code}`;
    btn.textContent = label;
    return btn;
  };

  slot.replaceChildren();
  slot.classList.add("is-unlocked");

  if (view === "card-pill") {
    slot.append(copyBtn("pill sovereign-code", `${percent || 10}% off with code ${code}`));
    return;
  }
  if (view === "code-pill" || view === "hub-button" || view === "detail-copy") {
    slot.append(copyBtn("code-pill", code));
    return;
  }
  if (view === "copy-code") {
    slot.append(copyBtn("code-pill", `Copy ${code}`));
    return;
  }
  if (view === "offer-copy") {
    slot.append(copyBtn("primary-btn", "Copy promo code"));
    return;
  }
  if (view === "speaker-pill") {
    const pill = document.createElement("span");
    pill.className = "pill";
    pill.textContent = `${percent || 10}% off · ${code}`;
    slot.append(pill);
    return;
  }
  if (view === "hub-line") {
    slot.append("Promo code: ");
    const strong = document.createElement("strong");
    strong.textContent = code;
    slot.append(strong);
    if (percent != null) slot.append(` · ${percent}% off`);
    return;
  }
  if (view === "detail-line") {
    const strong = document.createElement("strong");
    strong.textContent = `${name} promo code: ${code}${percent != null ? ` (${percent}% off)` : ""}`;
    slot.append(strong);
    return;
  }
  if (view === "fact") {
    slot.append(percent != null ? `Code ${code} for ${percent}% off` : `Code ${code}`);
    return;
  }
  if (view === "event-code") {
    slot.append(`Discount code ${code}`);
    return;
  }
  if (view === "faq") {
    slot.append(code);
    return;
  }
  slot.append(copyBtn("code-pill", code));
}

function revealAllGatedPromos() {
  const map = gatedMap();
  document.querySelectorAll("[data-gated-promo]").forEach((slot) => {
    const promo = map[slot.dataset.gatedPromo];
    if (!promo?.code) return;
    if (slot.querySelector(".gated-unlocked")) {
      slot.classList.add("is-unlocked");
      return;
    }
    revealNode(slot, promo);
  });
  document.querySelectorAll("[data-gated-faq]").forEach((node) => {
    if (node.parentElement?.querySelector(".gated-unlocked")) return;
    const promo = map[node.dataset.gatedFaq];
    if (!promo?.code) return;
    node.textContent = node.dataset.gatedFaqUnlocked?.replaceAll("{code}", promo.code) || promo.code;
  });
}

function applyUnlockedState() {
  markUnlocked();
  revealAllGatedPromos();
  hidePopup(false);
}

function setStatus(form, kind, message) {
  const status = form.querySelector("[data-form-status]");
  if (!status) return;
  status.hidden = !message;
  status.classList.toggle("ok", kind === "ok");
  status.classList.toggle("err", kind === "err");
  status.textContent = message || "";
}

function kitSucceeded(payload) {
  if (!payload || typeof payload !== "object") return true;
  if (payload.status === "failed" || payload.status === "quarantined") return false;
  if (payload.errors) return false;
  return true;
}

function kitActionFor(form) {
  const action = String(form?.getAttribute("action") || "").trim();
  if (action.includes("/forms/9003632/")) return KIT_POPUP_ACTION;
  if (action.includes("/forms/8960292/")) return KIT_INLINE_ACTION;
  return action || KIT_INLINE_ACTION;
}

async function subscribeToKit(email, form) {
  const body = new URLSearchParams({ email_address: email });
  const response = await fetch(kitActionFor(form), {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !kitSucceeded(payload)) {
    const message = payload?.errors?.messages?.[0] || "Please check the email and try again.";
    throw new Error(message);
  }
  return payload;
}

function unlockUi() {
  applyUnlockedState();
}

function consumeUnlockConfirm() {
  let params;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    return false;
  }
  if (params.get("unlock") !== "confirmed") return false;
  unlockUi();
  params.delete("unlock");
  const search = params.toString();
  const next = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
  try {
    history.replaceState(history.state, "", next);
  } catch {
    // Ignore history errors in restricted environments.
  }
  return true;
}

function showUnlockToast() {
  document.querySelector("[data-promo-unlock-toast]")?.remove();
  const toast = document.createElement("div");
  toast.className = "promo-unlock-toast";
  toast.dataset.promoUnlockToast = "";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.textContent = UNLOCK_TOAST;
  document.body.append(toast);
  window.setTimeout(() => {
    toast.classList.add("is-leaving");
    window.setTimeout(() => toast.remove(), 280);
  }, TOAST_MS);
}

function showPendingConfirm(form) {
  markPendingConfirm();
  form.classList.add("is-pending-confirm");
  form.querySelectorAll("label, input, button[type='submit']").forEach((node) => {
    node.hidden = true;
  });
  setStatus(form, "ok", PENDING_MESSAGE);
}

function bindKitForm(form) {
  if (!form || form.dataset.kitBound === "true") return;
  form.dataset.kitBound = "true";
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = String(form.querySelector('[name="email_address"]')?.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus(form, "err", "Enter a valid email address.");
      form.querySelector('[name="email_address"]')?.focus();
      return;
    }
    const button = form.querySelector('[type="submit"]');
    const idle = button?.textContent || "Subscribe";
    if (button) {
      button.disabled = true;
      button.textContent = "Subscribing…";
    }
    setStatus(form, "", "");
    try {
      await subscribeToKit(email, form);
      form.reset();
      showPendingConfirm(form);
    } catch (error) {
      setStatus(form, "err", error.message || "Something went wrong. Please try again.");
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = idle;
      }
    }
  });
}

const unlockDialog = document.querySelector("[data-promo-unlock-dialog]");
const popup = document.querySelector("[data-newsletter-popup]");
let lastUnlockTrigger = null;
let popupOpen = false;
let unlockOpen = false;

function focusables(root) {
  return [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.hasAttribute("hidden") && el.offsetParent !== null);
}

function trapFocus(event, root) {
  if (event.key !== "Tab") return;
  const items = focusables(root);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function openUnlockModal(trigger) {
  if (!unlockDialog) return;
  lastUnlockTrigger = trigger || document.activeElement;
  hidePopup(false);
  unlockOpen = true;
  document.documentElement.classList.add("poc-unlock-open");
  if (typeof unlockDialog.showModal === "function") unlockDialog.showModal();
  else unlockDialog.setAttribute("open", "");
  unlockDialog.querySelector("[data-unlock-email]")?.focus({ preventScroll: true });
}

function closeUnlockModal() {
  if (!unlockDialog) return;
  unlockOpen = false;
  document.documentElement.classList.remove("poc-unlock-open");
  if (typeof unlockDialog.close === "function" && unlockDialog.open) unlockDialog.close();
  else unlockDialog.removeAttribute("open");
  if (lastUnlockTrigger && typeof lastUnlockTrigger.focus === "function") {
    lastUnlockTrigger.focus({ preventScroll: true });
  }
}

function hidePopup(remember) {
  if (!popup) return;
  popup.hidden = true;
  popup.classList.remove("is-open", "is-mobile");
  popupOpen = false;
  document.documentElement.classList.remove("poc-popup-open");
  if (remember) rememberPopup();
}

function showPopup() {
  if (!popup || popupOpen || unlockOpen || popupBlocked() || isUnlocked()) return;
  if (unlockDialog?.open) return;
  const mobile = window.matchMedia("(max-width: 760px)").matches;
  popup.hidden = false;
  popup.classList.add("is-open");
  popup.classList.toggle("is-mobile", mobile);
  popup.setAttribute("aria-modal", mobile ? "false" : "true");
  popupOpen = true;
  rememberPopup();
  if (!mobile) {
    document.documentElement.classList.add("poc-popup-open");
    popup.querySelector("#newsletter-popup-email")?.focus({ preventScroll: true });
  }
}

function schedulePopup() {
  if (popupBlocked() || isUnlocked()) return;
  let shown = false;
  const tryShow = () => {
    if (shown) return;
    shown = true;
    showPopup();
  };
  window.setTimeout(tryShow, 20000);
  const onScroll = () => {
    const scrolled = window.scrollY + window.innerHeight;
    const height = Math.max(document.documentElement.scrollHeight, 1);
    if (scrolled / height >= 0.5) {
      window.removeEventListener("scroll", onScroll);
      tryShow();
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  if (window.matchMedia("(pointer: fine)").matches) {
    document.addEventListener("mouseout", (event) => {
      if (event.clientY > 0 || event.relatedTarget) return;
      tryShow();
    });
  }
}

document.addEventListener("click", (event) => {
  const opener = event.target.closest("[data-unlock-open]");
  if (opener) {
    event.preventDefault();
    openUnlockModal(opener);
    return;
  }
  if (event.target.closest("[data-unlock-close]") || event.target === unlockDialog) {
    closeUnlockModal();
    return;
  }
  if (event.target.closest("[data-popup-close]")) {
    hidePopup(true);
  }
});

unlockDialog?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeUnlockModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (unlockOpen) {
      event.preventDefault();
      closeUnlockModal();
      return;
    }
    if (popupOpen) {
      event.preventDefault();
      hidePopup(true);
    }
  }
  if (unlockOpen && unlockDialog) trapFocus(event, unlockDialog);
  else if (popupOpen && popup && popup.getAttribute("aria-modal") === "true") trapFocus(event, popup);
});

document.querySelectorAll("form[data-kit-form]").forEach(bindKitForm);

const confirmedNow = consumeUnlockConfirm();

if (isUnlocked()) {
  applyUnlockedState();
} else {
  schedulePopup();
}

window.addEventListener("storage", (event) => {
  if (event.key !== UNLOCK_KEY || event.newValue !== "1") return;
  applyUnlockedState();
});

if (confirmedNow) showUnlockToast();
