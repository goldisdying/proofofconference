const STORAGE_KEY = "poc-speaker-booking-pilot:";
const OWNER_DEVICE_KEY = "poc-speaker-owner-device:";
const CLAIM_PENDING_KEY = "poc-speaker-claim-pending:";
const CLAIM_LABEL = "Claim this profile";
const CLAIM_PENDING_LABEL = "Claim pending";
const MANUAL_REVIEW_COPY = "This profile doesn't have an X handle on file yet — your submission will be reviewed and verified before going live.";
const CLAIM_PENDING_COPY = "Your claim is being processed and should go live within five to ten minutes, unless it's flagged for manual review.";
const CLAIM_EMAIL_SAVED_COPY = "Saved — once your checkmark is live, use this email to sign in and edit your profile.";
const OWNER_EDIT_LABEL = "Sign in to edit your profile";
const MAGIC_LINK_SENT =
  "If that email matches this profile, we've sent a sign-in link. Check your inbox—it expires in 30 minutes.";
const PHOTO_SYNC_SOURCES = new Set(["none", "x", "linkedin", "instagram", "upload"]);
const PHOTO_UPLOAD_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const FEE_TYPES = new Set(["Set fee", "No", "Prefer not to say", "It depends"]);
const FORMAT_ORDER = ["Keynotes", "Panels", "Workshops", "Fireside chats"];
const TRAVEL_OPTIONS = ["Yes", "No", "It depends"];
const TRAVEL_MAIN_OPTIONS = ["All travel", "Yes", "No", "It depends"];
const SOCIAL_PLATFORMS = ["X", "LinkedIn", "Instagram", "TikTok", "YouTube", "Nostr", "GitHub", "Website", "Other"];
const EDITABLE_SOCIAL_PLATFORMS = SOCIAL_PLATFORMS.filter((platform) => platform !== "X");
const MAX_SOCIAL_LINKS = 12;
const MAX_SOCIAL_URL = 500;
const DEFAULT_SOCIAL_LINKS = [];
const SOCIAL_ICON_PATHS = {
  X: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z",
  LinkedIn: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  Instagram: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z",
  TikTok: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
  YouTube: "M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.54 3.6 12 3.6 12 3.6s-7.54 0-9.38.46A3.02 3.02 0 0 0 .5 6.2 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14C4.46 20.4 12 20.4 12 20.4s7.54 0 9.38-.46a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.8zM9.75 15.52V8.48L15.82 12 9.75 15.52z",
  Nostr: "M12 2.2c-3.7 0-6.8 2.4-7.9 5.7C2.4 8.3 1.2 9.8 1.2 11.6c0 1.5.8 2.8 2 3.5-.2.7-.3 1.4-.3 2.1 0 2.6 2.1 4.6 4.6 4.6.8 0 1.6-.2 2.2-.6.7.4 1.5.6 2.3.6s1.6-.2 2.3-.6c.6.4 1.4.6 2.2.6 2.5 0 4.6-2 4.6-4.6 0-.7-.1-1.4-.3-2.1 1.2-.7 2-2 2-3.5 0-1.8-1.2-3.3-2.9-3.7C18.8 4.6 15.7 2.2 12 2.2zm-3.1 8.1c.7 0 1.2.6 1.2 1.2s-.5 1.2-1.2 1.2-1.2-.6-1.2-1.2.5-1.2 1.2-1.2zm6.2 0c.7 0 1.2.6 1.2 1.2s-.5 1.2-1.2 1.2-1.2-.6-1.2-1.2.5-1.2 1.2-1.2zM8.4 16.1c.9.8 2.2 1.3 3.6 1.3s2.7-.5 3.6-1.3c.2-.2.2-.5 0-.7s-.5-.2-.7 0c-.7.6-1.7 1-2.9 1s-2.2-.4-2.9-1c-.2-.2-.5-.2-.7 0s-.2.5 0 .7z",
  GitHub: "M12 .3a12 12 0 0 0-3.79 23.4c.6.11.82-.26.82-.58v-2.02c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.82.58A12 12 0 0 0 12 .3z",
};
const DEFAULTS = {
  headline: "",
  formats: ["Keynotes", "Panels", "Workshops"],
  travelCovered: "All travel",
  flightCovered: "Yes",
  hotelCovered: "Yes",
  travelBreakdown: false,
  feeType: "It depends",
  feeAmount: "",
  accountEmail: "",
  bookingEmail: "",
  useSameBookingEmail: false,
  bio: "",
  missedPastConferences: "",
  openToModerating: false,
  socialLinks: DEFAULT_SOCIAL_LINKS,
};
let activeHandle = "";
let activeDefaults = DEFAULTS;
let storageKey = STORAGE_KEY;
let ownerDeviceKey = OWNER_DEVICE_KEY;
let claimPendingKey = CLAIM_PENDING_KEY;
let activeSpeakerName = "";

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

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function renderBookingContact(node, bookingEmail) {
  const email = String(bookingEmail || "").trim();
  if (isValidEmail(email)) {
    const link = document.createElement("a");
    link.href = `mailto:${encodeURIComponent(email)}`;
    link.textContent = email;
    node.replaceChildren(link);
    return;
  }
  node.textContent = "Private for booking requests";
}

function syncSameBookingEmail(form) {
  const same = form?.querySelector("[data-claim-same-booking-email]");
  const account = form?.querySelector("[data-claim-account-email]");
  const booking = form?.querySelector("[data-claim-booking-email]");
  if (!booking) return;
  const checked = Boolean(same?.checked);
  booking.readOnly = checked;
  if (checked) booking.value = String(account?.value || "").trim();
}

function parsePublishedDefaults(root) {
  try {
    const parsed = JSON.parse(String(root?.dataset.publishedDefaults || ""));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function originalBio(root) {
  return String(root?.dataset.originalBio || "").trim();
}

function originalSocials(root) {
  const locked = lockedXUrl(activeHandle);
  const fallback = locked ? [{ platform: "X", url: locked }] : [];
  try {
    const parsed = JSON.parse(String(root?.dataset.originalSocials || "[]"));
    const links = normalizeSocialLinks(parsed, { requireUrls: false, handle: activeHandle });
    return links.length ? links : fallback.map((link) => ({ ...link }));
  } catch {
    return fallback.map((link) => ({ ...link }));
  }
}

function lockedXUrl(handle = activeHandle) {
  const clean = String(handle || "").replace(/^@/, "").trim();
  return clean ? `https://x.com/${clean}` : "";
}

function isSafeHttpUrl(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.length > MAX_SOCIAL_URL) return false;
  if (/[\s<>'"`]/.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (!parsed.hostname) return false;
    return true;
  } catch {
    return false;
  }
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function isXUrl(url) {
  const host = hostnameOf(url);
  return host === "x.com" || host === "twitter.com";
}

function canonicalSocialUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "") || "";
    return `${parsed.protocol}//${host}${path}${parsed.search}`.toLowerCase();
  } catch {
    return String(url || "").trim().toLowerCase();
  }
}

function platformFromUrl(url, fallback = "Other") {
  const host = hostnameOf(url);
  if (host === "x.com" || host === "twitter.com") return "X";
  if (host.endsWith("linkedin.com")) return "LinkedIn";
  if (host.endsWith("instagram.com")) return "Instagram";
  if (host.endsWith("tiktok.com")) return "TikTok";
  if (host === "youtube.com" || host === "youtu.be" || host.endsWith(".youtube.com")) return "YouTube";
  if (host === "github.com" || host.endsWith(".github.com")) return "GitHub";
  if (host.includes("nostr") || host === "njump.me" || host === "primal.net" || host === "snort.social") return "Nostr";
  return fallback;
}

function normalizeSocialLinks(raw, { requireUrls = true, handle = activeHandle } = {}) {
  const locked = { platform: "X", url: lockedXUrl(handle) };
  const source = Array.isArray(raw) ? raw : [];
  const links = [locked];
  const seenUrls = new Set([canonicalSocialUrl(locked.url)]);
  const seenPlatforms = new Set(["X"]);

  for (const item of source) {
    const platformRaw = String(item?.platform || item?.label || "").trim();
    const url = String(item?.url || item?.href || "").trim();
    if (!platformRaw && !url) continue;
    if (platformRaw === "X" || isXUrl(url)) continue;
    const platform = SOCIAL_PLATFORMS.includes(platformRaw) ? platformRaw : platformFromUrl(url, "Other");
    if (platform === "X") continue;
    if (!url) {
      if (requireUrls) continue;
      continue;
    }
    if (!isSafeHttpUrl(url)) continue;
    const canonical = canonicalSocialUrl(url);
    if (seenUrls.has(canonical)) continue;
    if (platform !== "Other" && platform !== "Website" && seenPlatforms.has(platform)) continue;
    seenUrls.add(canonical);
    if (platform !== "Other") seenPlatforms.add(platform);
    links.push({ platform, url });
    if (links.length >= MAX_SOCIAL_LINKS) break;
  }
  return links;
}

function socialLinkError(raw) {
  const source = Array.isArray(raw) ? raw : [];
  for (const item of source) {
    const platform = String(item?.platform || "").trim();
    const url = String(item?.url || "").trim();
    if (!platform && !url) continue;
    if (platform === "X" || isXUrl(url)) continue;
    if (!SOCIAL_PLATFORMS.includes(platform) || platform === "X") {
      return "Choose a valid social platform.";
    }
    if (!url) return "Add a URL for each social account.";
    if (!isSafeHttpUrl(url)) return "Social links must start with https:// or http://.";
  }
  return "";
}

function normalize(raw, fallbackBio = "", fallbackSocials = DEFAULT_SOCIAL_LINKS) {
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
    headline: String(raw?.headline || activeDefaults.headline).trim() || activeDefaults.headline,
    formats: formats.length ? formats : [...DEFAULTS.formats],
    travelCovered,
    flightCovered,
    hotelCovered,
    travelBreakdown: Boolean(raw?.travelBreakdown) && canBreakDown,
    feeType,
    feeAmount: keepsFeeAmount(feeType) ? String(raw?.feeAmount || "").trim() : "",
    accountEmail: String(raw?.accountEmail || raw?.contactEmail || activeDefaults.accountEmail).trim() || activeDefaults.accountEmail,
    bookingEmail: String(raw?.bookingEmail || activeDefaults.bookingEmail).trim() || activeDefaults.bookingEmail,
    useSameBookingEmail: asBoolean(raw?.useSameBookingEmail),
    bio,
    missedPastConferences: joinMissedConferences(splitMissedConferences(raw?.missedPastConferences)),
    openToModerating: asBoolean(raw?.openToModerating ?? raw?.open_to_moderating),
    socialLinks: normalizeSocialLinks(
      Array.isArray(raw?.socialLinks) ? raw.socialLinks : Array.isArray(raw?.social_links) ? raw.social_links : fallbackSocials,
      { requireUrls: false, handle: activeHandle },
    ),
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

function socialRows(form) {
  return [...(form?.querySelectorAll("[data-claim-social-row]") || [])];
}

function collectSocialLinks(form) {
  return socialRows(form).map((row) => ({
    platform: String(row.querySelector("[data-claim-social-platform]")?.value || "").trim(),
    url: String(row.querySelector("[data-claim-social-url]")?.value || "").trim(),
  }));
}

function fillSocialSelect(select, platform, { locked = false } = {}) {
  const options = locked ? ["X"] : EDITABLE_SOCIAL_PLATFORMS;
  select.replaceChildren(
    ...options.map((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      return option;
    }),
  );
  select.value = options.includes(platform) ? platform : options[0];
}

function createSocialRow({ platform = "LinkedIn", url = "", locked = false, showAdd = false } = {}) {
  const row = document.createElement("div");
  row.className = `speaker-claim-social-row${locked ? " is-locked" : ""}`;
  row.dataset.claimSocialRow = "";
  if (locked) row.dataset.locked = "true";

  const select = document.createElement("select");
  select.name = "socialPlatform";
  select.dataset.claimSocialPlatform = "";
  select.setAttribute("aria-label", locked ? "Verified X platform" : "Social platform");
  fillSocialSelect(select, locked ? "X" : platform, { locked });
  if (locked) select.disabled = true;

  const input = document.createElement("input");
  input.type = "url";
  input.name = "socialUrl";
  input.dataset.claimSocialUrl = "";
  input.placeholder = "https://...";
  input.maxLength = MAX_SOCIAL_URL;
  input.value = locked ? lockedXUrl() : url;
  input.setAttribute("aria-label", locked ? "Verified X profile URL" : "Social account URL");
  if (locked) {
    input.disabled = true;
    input.readOnly = true;
  }

  row.append(select, input);

  if (locked) {
    const badge = document.createElement("span");
    badge.className = "speaker-claim-social-lock";
    badge.dataset.claimSocialLock = "";
    badge.title = "Verified";
    badge.setAttribute("aria-label", "Verified X account");
    badge.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 1.4A3.1 3.1 0 0 0 4.9 4.5V6H4.2A1.7 1.7 0 0 0 2.5 7.7v5.1A1.7 1.7 0 0 0 4.2 14.5h7.6a1.7 1.7 0 0 0 1.7-1.7V7.7A1.7 1.7 0 0 0 11.8 6h-.7V4.5A3.1 3.1 0 0 0 8 1.4zm1.6 4.6H6.4V4.5a1.6 1.6 0 1 1 3.2 0V6z"/></svg><span>Verified</span>`;
    row.append(badge);
  }

  if (showAdd) {
    const add = document.createElement("button");
    add.className = "speaker-claim-missed-add";
    add.type = "button";
    add.dataset.claimSocialAdd = "";
    add.setAttribute("aria-label", "Add another social account");
    add.textContent = "+";
    row.append(add);
  } else if (!locked) {
    const remove = document.createElement("button");
    remove.className = "speaker-claim-missed-remove";
    remove.type = "button";
    remove.dataset.claimSocialRemove = "";
    remove.setAttribute("aria-label", "Remove social account");
    remove.textContent = "×";
    row.append(remove);
  }

  return row;
}

function renderSocialRows(form, links) {
  const list = form?.querySelector("[data-claim-socials-list]");
  if (!list) return;
  const normalized = normalizeSocialLinks(links, { requireUrls: false });
  const rows = [
    createSocialRow({ locked: true, showAdd: true }),
    ...normalized
      .filter((link) => link.platform !== "X")
      .map((link) => createSocialRow({ platform: link.platform, url: link.url })),
  ];
  list.replaceChildren(...rows);
}

function addSocialRow(form) {
  const list = form?.querySelector("[data-claim-socials-list]");
  if (!list) return;
  if (socialRows(form).length >= MAX_SOCIAL_LINKS) return;
  const row = createSocialRow({ platform: "YouTube", url: "" });
  list.append(row);
  row.querySelector("[data-claim-social-url]")?.focus();
}

function removeSocialRow(form, button) {
  const row = button?.closest("[data-claim-social-row]");
  if (!row || row.dataset.locked === "true") return;
  const fallback = row.previousElementSibling?.querySelector("[data-claim-social-url], [data-claim-social-add]")
    || row.nextElementSibling?.querySelector("[data-claim-social-url], [data-claim-social-add]");
  row.remove();
  fallback?.focus();
}

function socialIconMarkup(platform) {
  if (platform === "Website") {
    return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M3.2 12h17.6M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z" stroke="currentColor" stroke-width="1.8"/></svg>`;
  }
  if (platform === "Other" || !SOCIAL_ICON_PATHS[platform]) {
    return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none"><path d="M10 13.2a4.6 4.6 0 0 0 6.5 0l2-2a4.6 4.6 0 1 0-6.5-6.5l-1.1 1.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M14 10.8a4.6 4.6 0 0 0-6.5 0l-2 2a4.6 4.6 0 1 0 6.5 6.5l1.1-1.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="${SOCIAL_ICON_PATHS[platform]}"/></svg>`;
}

function renderPublicSocials(links, usePreview, originalHtml) {
  const root = document.querySelector(".speaker-profile .speaker-socials");
  if (!root) return;
  if (!usePreview) {
    if (originalHtml) root.innerHTML = originalHtml;
    return;
  }
  const normalized = normalizeSocialLinks(links, { requireUrls: true });
  root.replaceChildren(
    ...normalized.map((link) => {
      const anchor = document.createElement("a");
      anchor.className = "speaker-social";
      anchor.href = link.url;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.setAttribute("aria-label", link.platform);
      anchor.title = link.platform;
      anchor.setAttribute("role", "listitem");
      anchor.innerHTML = socialIconMarkup(link.platform);
      return anchor;
    }),
  );
}

function loadPreview(fallbackBio, fallbackSocials = DEFAULT_SOCIAL_LINKS) {
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) {
      return { ...activeDefaults, formats: [...activeDefaults.formats], bio: fallbackBio, socialLinks: fallbackSocials };
    }
    return normalize(JSON.parse(stored), fallbackBio, fallbackSocials);
  } catch {
    return { ...activeDefaults, formats: [...activeDefaults.formats], bio: fallbackBio, socialLinks: fallbackSocials };
  }
}

function savePreview(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    // Strict privacy modes can block storage; the confirmation popup should still open.
  }
}

function clearPreview() {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Ignore storage failures while resetting a local preview.
  }
}

function clearSpeakerStorage() {
  try {
    const keys = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key && (
        key.startsWith("poc-speaker-owner-device:")
        || key.startsWith("poc-speaker-booking-pilot:")
        || key.startsWith("poc-speaker-claim-pending:")
      )) {
        keys.push(key);
      }
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Ignore storage failures on sign-out.
  }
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
  banner.classList.toggle("warn", kind === "warn");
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
  return "X";
}

function renderCard(root, data, isPreview, fallbackBio, originalSocialHtml = "") {
  const headline = root.querySelector("[data-booking-headline]");
  const headlineField = root.querySelector("[data-booking-headline-field]");
  const formats = root.querySelector("[data-booking-formats]");
  const moderating = root.querySelector("[data-booking-moderating]");
  const travel = root.querySelector("[data-booking-travel]");
  const travelDetail = root.querySelector("[data-booking-travel-detail]");
  const fee = root.querySelector("[data-booking-fee]");
  const contact = root.querySelector("[data-booking-contact]");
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
  if (contact) renderBookingContact(contact, data.bookingEmail);
  if (bioNode) bioNode.textContent = isPreview ? data.bio : fallbackBio;
  renderPublicSocials(data.socialLinks, isPreview, originalSocialHtml);
  if (review) review.hidden = !(isPreview && data.missedPastConferences);
  if (reset) reset.hidden = !isPreview;
}

function fillForm(form, data) {
  const headline = form.querySelector("[data-claim-headline]");
  const accountEmail = form.querySelector("[data-claim-account-email]");
  const bookingEmail = form.querySelector("[data-claim-booking-email]");
  const sameBookingEmail = form.querySelector("[data-claim-same-booking-email]");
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
  if (accountEmail) accountEmail.value = data.accountEmail || "";
  if (bookingEmail) bookingEmail.value = data.bookingEmail || "";
  if (sameBookingEmail) {
    sameBookingEmail.checked = Boolean(data.useSameBookingEmail)
      || Boolean(data.accountEmail && data.bookingEmail && data.accountEmail === data.bookingEmail);
  }
  syncSameBookingEmail(form);
  if (feeType) feeType.value = data.feeType;
  if (travel) travel.value = data.travelCovered;
  if (flight) flight.value = data.flightCovered;
  if (hotel) hotel.value = data.hotelCovered;
  if (breakdown) breakdown.open = Boolean(data.travelBreakdown);
  syncTravelBreakdown(form);
  if (feeAmount) feeAmount.value = data.feeAmount || "";
  if (bio) bio.value = data.bio || "";
  renderMissedRows(form, data.missedPastConferences || "");
  renderSocialRows(form, data.socialLinks || DEFAULT_SOCIAL_LINKS);
  if (moderating) moderating.checked = Boolean(data.openToModerating);
  if (review) review.hidden = !data.missedPastConferences;
  for (const box of form.querySelectorAll('input[name="formats"]')) {
    box.checked = data.formats.includes(box.value);
  }
  syncFeeFields(form);
}

function readForm(form, fallbackBio, fallbackSocials = DEFAULT_SOCIAL_LINKS) {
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
    accountEmail: form.querySelector("[data-claim-account-email]")?.value,
    bookingEmail: form.querySelector("[data-claim-same-booking-email]")?.checked
      ? form.querySelector("[data-claim-account-email]")?.value
      : form.querySelector("[data-claim-booking-email]")?.value,
    useSameBookingEmail: Boolean(form.querySelector("[data-claim-same-booking-email]")?.checked),
    bio: form.querySelector("[data-claim-bio]")?.value,
    missedPastConferences: collectMissedConferences(form),
    openToModerating: Boolean(form.querySelector("[data-claim-moderating]")?.checked),
    socialLinks: collectSocialLinks(form),
  }, fallbackBio, fallbackSocials);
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
    return localStorage.getItem(ownerDeviceKey) === "1";
  } catch {
    return false;
  }
}

function setOwnerDeviceFlag() {
  try {
    localStorage.setItem(ownerDeviceKey, "1");
  } catch {
    // Ignore private-mode storage failures; the live session still gates editing.
  }
}

function clearOwnerDeviceFlag() {
  try {
    localStorage.removeItem(ownerDeviceKey);
  } catch {
    // Ignore storage failures on sign-out.
  }
}

function hasClaimPendingFlag() {
  try {
    return localStorage.getItem(claimPendingKey) === "1";
  } catch {
    return false;
  }
}

function setClaimPendingFlag() {
  try {
    localStorage.setItem(claimPendingKey, "1");
  } catch {
    // Ignore private-mode storage failures; the live session still gates the pending button.
  }
}

function clearClaimPendingFlag() {
  try {
    localStorage.removeItem(claimPendingKey);
  } catch {
    // Ignore storage failures on sign-out.
  }
}

function hasProfilePath(url) {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, "");
    return Boolean(path && path !== "/");
  } catch {
    return false;
  }
}

function setVerifiedUi(root, verified, ownerDevice = hasOwnerDeviceFlag(), pending = hasClaimPendingFlag()) {
  const booking = document.querySelector("[data-speaker-booking-pilot]");
  const claimed = root?.dataset.claimed === "true" || booking?.dataset.claimed === "true";
  const claimBtn = root.querySelector("[data-claim-open]");
  const label = claimBtn?.querySelector(".speaker-claim-beam-label");
  const note = root.querySelector("[data-claim-note]");
  const verifiedBox = document.querySelector("[data-claim-verified]");
  const signIn = document.querySelector("[data-booking-signin]");
  if (claimed) {
    if (claimBtn) {
      claimBtn.hidden = true;
      claimBtn.disabled = false;
      claimBtn.classList.remove("is-claim-pending");
      claimBtn.removeAttribute("aria-disabled");
    }
    if (note) note.hidden = true;
    if (verifiedBox) verifiedBox.hidden = !verified;
    if (signIn) signIn.hidden = Boolean(verified);
    return;
  }
  const claimPending = Boolean(verified || pending);
  if (claimBtn) {
    claimBtn.hidden = false;
    claimBtn.disabled = claimPending;
    claimBtn.classList.toggle("is-claim-pending", claimPending);
    if (claimPending) claimBtn.setAttribute("aria-disabled", "true");
    else claimBtn.removeAttribute("aria-disabled");
  }
  if (label) label.textContent = claimPending ? CLAIM_PENDING_LABEL : CLAIM_LABEL;
  if (note) note.hidden = claimPending;
  if (verifiedBox) verifiedBox.hidden = !claimPending;
  if (signIn) signIn.hidden = true;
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
  const claimKeys = ["claim", "x_user", "provider", "edit", "claim_error"];
  const hadClaimParams = claimKeys.some((key) => url.searchParams.has(key));
  if (!hadClaimParams) return;
  for (const key of claimKeys) url.searchParams.delete(key);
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
  const bookingEnabled = root?.dataset.bookingEnabled === "true";
  if (!root || !claimRoot || !dialog || !chooser || root.dataset.bound === "true") return;
  if (bookingEnabled && !bookingDialog) return;
  root.dataset.bound = "true";

  const pageSlug = String(root.dataset.speakerSlug || "");
  activeHandle = String(claimRoot.dataset.xHandle || root.dataset.xHandle || "").replace(/^@/, "");
  activeSpeakerName = String(root.dataset.speakerName || claimRoot.dataset.speakerName || "");
  storageKey = `poc-speaker-booking-pilot:${pageSlug}`;
  ownerDeviceKey = `poc-speaker-owner-device:${pageSlug}`;
  claimPendingKey = `poc-speaker-claim-pending:${pageSlug}`;
  const pageHeadline = String(root.dataset.originalHeadline || "").trim();
  const publishedDefaults = parsePublishedDefaults(root);
  activeDefaults = publishedDefaults
    ? {
        ...DEFAULTS,
        ...publishedDefaults,
        headline: String(publishedDefaults.headline || pageHeadline).trim() || pageHeadline,
        accountEmail: "",
        bookingEmail: String(publishedDefaults.bookingEmail || "").trim(),
        useSameBookingEmail: false,
        socialLinks: Array.isArray(publishedDefaults.socialLinks) ? publishedDefaults.socialLinks : [],
      }
    : {
        ...DEFAULTS,
        headline: pageHeadline,
        accountEmail: "",
        bookingEmail: "",
        useSameBookingEmail: false,
        socialLinks: [],
      };

  const form = dialog.querySelector("[data-claim-form]");
  const bookingForm = bookingDialog?.querySelector("[data-booking-form]");
  const openBtn = claimRoot.querySelector("[data-claim-open]");
  const bookingOpenBtn = root.querySelector("[data-booking-open]");
  const bookingCloseBtn = bookingDialog?.querySelector("[data-booking-close]");
  const closeBtn = dialog.querySelector("[data-claim-close]");
  const chooserCloseBtn = chooser.querySelector("[data-chooser-close]");
  const signOutBtn = document.querySelector("[data-claim-signout]");
  const retryBtn = claimRoot.querySelector("[data-claim-retry]");
  const resetBtn = claimRoot.querySelector("[data-booking-reset]");
  const expectedHandle = activeHandle;
  const fallbackBio = originalBio(root);
  const fallbackSocials = originalSocials(root);
  const socialRoot = document.querySelector(".speaker-profile .speaker-socials");
  const originalSocialHtml = socialRoot?.innerHTML || "";
  let preview = loadPreview(fallbackBio, fallbackSocials);
  let usingPreview = false;
  try {
    usingPreview = Boolean(localStorage.getItem(storageKey));
  } catch {
    usingPreview = false;
  }
  let verified = false;
  let manualReview = false;
  let photoUploadEnabled = false;
  let photoUploadDataUrl = "";
  let ownerDevice = hasOwnerDeviceFlag();
  let claimPending = hasClaimPendingFlag();
  const magicDialog = document.querySelector("[data-magic-dialog]");
  const magicForm = magicDialog?.querySelector("[data-magic-form]");
  const magicOpenBtn = root.querySelector("[data-magic-open]");

  renderCard(root, preview, usingPreview, fallbackBio, originalSocialHtml);
  if (form) fillForm(form, preview);
  markBookingLoaded(bookingForm);
  setVerifiedUi(claimRoot, verified, ownerDevice, claimPending);

  function hideClaimPanels() {
    const confirm = dialog.querySelector("[data-claim-confirm]");
    const pending = dialog.querySelector("[data-claim-pending]");
    if (confirm) confirm.hidden = true;
    if (pending) pending.hidden = true;
  }

  function clearClaimHoneypot() {
    const honey = form?.querySelector("[name=_gotcha]");
    if (honey) honey.value = "";
  }

  function showClaimForm() {
    hideClaimPanels();
    if (form) form.hidden = false;
    dialog.setAttribute("aria-labelledby", "speaker-claim-title");
    dialog.setAttribute("aria-describedby", "speaker-claim-copy");
  }

  function showClaimConfirmation() {
    const confirm = dialog.querySelector("[data-claim-confirm]");
    const title = confirm?.querySelector("[data-claim-confirm-title]");
    const copy = confirm?.querySelector("[data-claim-confirm-copy]");
    const pageClaimed = claimRoot.dataset.claimed === "true" || root.dataset.claimed === "true";
    hideClaimPanels();
    if (form) form.hidden = true;
    if (title) title.textContent = pageClaimed ? "Profile saved" : "Claim submitted";
    if (copy) {
      copy.textContent = pageClaimed
        ? "Your profile updates are saved."
        : CLAIM_PENDING_COPY;
    }
    if (confirm) confirm.hidden = false;
    dialog.setAttribute("aria-labelledby", "speaker-claim-confirm-title");
    dialog.setAttribute("aria-describedby", "speaker-claim-confirm-copy");
    confirm?.querySelector("[data-claim-done]")?.focus({ preventScroll: true });
  }

  function resetClaimPending(session) {
    const pending = dialog.querySelector("[data-claim-pending]");
    const formEl = pending?.querySelector("[data-claim-pending-email-form]");
    const saved = pending?.querySelector("[data-claim-pending-saved]");
    const savedDone = pending?.querySelector("[data-claim-pending-saved-done]");
    const emailInput = pending?.querySelector("[data-claim-pending-email]");
    const copy = pending?.querySelector("[data-claim-pending-copy]");
    if (copy) copy.textContent = CLAIM_PENDING_COPY;
    if (formEl) formEl.hidden = false;
    if (saved) saved.hidden = true;
    if (savedDone) savedDone.hidden = true;
    setStatus(pending?.querySelector("[data-claim-pending-status]"), "", "");
    const prefill = String(session?.accountEmail || "").trim()
      || (String(session?.username || "").includes("@") ? String(session.username).trim() : "");
    if (emailInput) emailInput.value = isValidEmail(prefill) ? prefill : "";
  }

  function showClaimPending(session) {
    const pending = dialog.querySelector("[data-claim-pending]");
    hideClaimPanels();
    if (form) form.hidden = true;
    resetClaimPending(session);
    if (pending) pending.hidden = false;
    dialog.setAttribute("aria-labelledby", "speaker-claim-pending-title");
    dialog.setAttribute("aria-describedby", "speaker-claim-pending-copy");
    openDialogElement(dialog);
    resetDialogScroll(dialog);
    pending?.querySelector("[data-claim-pending-email]")?.focus({ preventScroll: true });
  }

  function openEditor() {
    const pageClaimed = claimRoot.dataset.claimed === "true" || root.dataset.claimed === "true";
    if (!verified || !pageClaimed) return;
    showClaimForm();
    setStatus(dialog.querySelector("[data-claim-status]"), "", "");
    if (form) {
      fillForm(form, preview);
      syncFeeFields(form);
      resetPhotoSync();
      clearClaimHoneypot();
    }
    openDialogElement(dialog);
    resetDialogScroll(dialog);
    focusWithoutScroll(form?.querySelector("[data-claim-headline]"));
    requestAnimationFrame(() => resetDialogScroll(dialog));
  }

  function photoSourceAvailable(source, links) {
    if (source === "none") return true;
    if (source === "upload") return photoUploadEnabled;
    return links.some((link) => {
      const platform = String(link?.platform || "");
      const url = String(link?.url || "").trim();
      if (!isSafeHttpUrl(url) || !hasProfilePath(url)) return false;
      if (source === "x") return platform === "X" || isXUrl(url);
      if (source === "linkedin") return platform === "LinkedIn" || hostnameOf(url).endsWith("linkedin.com");
      if (source === "instagram") return platform === "Instagram" || hostnameOf(url).endsWith("instagram.com");
      return false;
    });
  }

  function syncPhotoSources() {
    const links = collectSocialLinks(form);
    const inputs = [...(form?.querySelectorAll("[data-claim-photo-source]") || [])];
    let selectedBlocked = false;
    for (const input of inputs) {
      const available = photoSourceAvailable(input.value, links);
      input.disabled = !available;
      const option = input.closest(".speaker-claim-photo-option");
      option?.classList.toggle("is-available", available);
      option?.classList.toggle("is-disabled", !available);
      if (input.checked && !available) selectedBlocked = true;
    }
    if (selectedBlocked) {
      const keep = form?.querySelector('[data-claim-photo-source][value="none"]');
      if (keep) keep.checked = true;
    }
    for (const input of inputs) {
      input.closest(".speaker-claim-photo-option")?.classList.toggle("is-selected", input.checked && !input.disabled);
    }
    const uploadSelected = form?.querySelector('[data-claim-photo-source][value="upload"]')?.checked;
    const wrap = form?.querySelector("[data-claim-photo-file-wrap]");
    if (wrap) wrap.hidden = !(photoUploadEnabled && uploadSelected);
  }

  function setPhotoUploadEnabled(enabled) {
    photoUploadEnabled = Boolean(enabled);
    const option = form?.querySelector("[data-claim-photo-upload-option]");
    const help = form?.querySelector("[data-claim-photo-help]");
    if (option) option.hidden = !photoUploadEnabled;
    if (help) {
      help.textContent = photoUploadEnabled
        ? "Sync a public photo from X, LinkedIn, or Instagram, or upload a JPEG, PNG, or WebP. Uploaded photos are screened before they can go live."
        : "We pull your public profile photo from X, LinkedIn, or Instagram—no file uploads needed.";
    }
    syncPhotoSources();
  }

  function showPhotoPreview(dataUrl) {
    const preview = form?.querySelector("[data-claim-photo-preview]");
    const fallback = form?.querySelector("[data-claim-photo-fallback]");
    if (preview && dataUrl) {
      preview.src = dataUrl;
      preview.hidden = false;
    }
    if (fallback) fallback.hidden = Boolean(dataUrl);
  }

  async function compressPhotoFile(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare that photo.");
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    return canvas.toDataURL("image/jpeg", 0.85);
  }

  function resetPhotoSync() {
    const keep = form?.querySelector('[data-claim-photo-source][value="none"]');
    if (keep) keep.checked = true;
    photoUploadDataUrl = "";
    const file = form?.querySelector("[data-claim-photo-file]");
    if (file) file.value = "";
    const wrap = form?.querySelector("[data-claim-photo-file-wrap]");
    if (wrap) wrap.hidden = true;
    syncPhotoSources();
  }

  function selectedPhotoSyncSource() {
    const selected = form?.querySelector("[data-claim-photo-source]:checked");
    const value = String(selected?.value || "none");
    if (!PHOTO_SYNC_SOURCES.has(value)) return "none";
    if (selected?.disabled || !photoSourceAvailable(value, collectSocialLinks(form))) return "none";
    if (value === "upload" && !photoUploadDataUrl) return "none";
    return value;
  }

  function closeDialog() {
    closeDialogElement(dialog);
    const verifiedBox = document.querySelector("[data-claim-verified]");
    const focusTarget = verified && verifiedBox && !verifiedBox.hidden
      ? document.querySelector("[data-claim-edit]")
      : magicOpenBtn || openBtn;
    focusTarget?.focus();
  }

  function resetMagicDialog() {
    if (!magicDialog) return;
    const copy = magicDialog.querySelector("[data-magic-copy]");
    const fields = magicDialog.querySelector("[data-magic-fields]");
    const actions = magicDialog.querySelector("[data-magic-actions]");
    const alt = magicDialog.querySelector("[data-magic-alt]");
    const submit = magicForm?.querySelector("[data-magic-submit]");
    if (copy) {
      copy.hidden = false;
      copy.textContent = "Enter the email address on file for this profile and we'll send you a sign-in link.";
    }
    if (fields) fields.hidden = false;
    if (actions) actions.hidden = false;
    if (alt) alt.hidden = false;
    if (submit) {
      submit.disabled = false;
      submit.textContent = "Send sign-in link";
    }
    setStatus(magicDialog.querySelector("[data-magic-status]"), "", "");
  }

  function openMagicDialog() {
    if (!magicDialog) return;
    resetMagicDialog();
    openDialogElement(magicDialog);
    focusWithoutScroll(magicForm?.querySelector("[data-magic-email]"));
  }

  function closeMagicDialog() {
    closeDialogElement(magicDialog);
    magicOpenBtn?.focus();
  }

  function showMagicConfirmation(message) {
    if (!magicDialog) return;
    const copy = magicDialog.querySelector("[data-magic-copy]");
    const fields = magicDialog.querySelector("[data-magic-fields]");
    const actions = magicDialog.querySelector("[data-magic-actions]");
    const alt = magicDialog.querySelector("[data-magic-alt]");
    const status = magicDialog.querySelector("[data-magic-status]");
    if (copy) copy.hidden = true;
    if (fields) fields.hidden = true;
    if (actions) actions.hidden = true;
    if (alt) alt.hidden = true;
    setStatus(status, "ok", message);
    status?.focus?.({ preventScroll: true });
  }

  function openChooser() {
    const pageClaimed = claimRoot.dataset.claimed === "true" || root.dataset.claimed === "true";
    if (verified && pageClaimed) {
      openEditor();
      return;
    }
    if ((verified || claimPending) && !pageClaimed) {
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
    if (!bookingEnabled || !bookingDialog) return;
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
    closeDialogElement(magicDialog);
  }

  async function loadSession() {
    const params = new URLSearchParams(window.location.search);
    const claim = params.get("claim") || "";
    const editRequested = params.get("edit") === "1";
    const claimError = params.get("claim_error") || "";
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

    verified = Boolean(session.matched) && session.slug === pageSlug;
    setPhotoUploadEnabled(session.photoUploadEnabled === true);
    manualReview = verified && session.verificationStatus === "manual_review_required";
    document.querySelectorAll("[data-claim-manual-review]").forEach((node) => {
      node.hidden = !manualReview;
    });
    if (verified && session.provider === "x" && session.username) {
      activeHandle = String(session.username).replace(/^@/, "");
    }
    const pageClaimedNow = claimRoot.dataset.claimed === "true" || root.dataset.claimed === "true";
    if (pageClaimedNow) {
      clearClaimPendingFlag();
      claimPending = false;
    } else if (verified) {
      setClaimPendingFlag();
      claimPending = true;
    }
    if (verified) {
      setOwnerDeviceFlag();
      ownerDevice = true;
    }
    setVerifiedUi(claimRoot, verified, ownerDevice, claimPending);
    if (retryBtn) retryBtn.hidden = claim !== "mismatch";

    if (claimError === "invalid_link" || (editRequested && !verified)) {
      setBanner(
        claimRoot,
        "err",
        "This sign-in link is invalid or has expired. Use Sign in to edit to request a new one.",
      );
      stripClaimQueryParams();
      return;
    }

    if (verified || claim === "verified" || claim === "pending") {
      const pageClaimed = claimRoot.dataset.claimed === "true" || root.dataset.claimed === "true";
      const freshOauthReturn = (claim === "pending" || claim === "verified")
        && verified
        && !pageClaimed
        && session.provider !== "email";
      if (verified && !pageClaimed) {
        setBanner(claimRoot, manualReview ? "warn" : "ok", CLAIM_PENDING_COPY);
      } else if (verified) {
        const signedIn = session.provider === "linkedin"
          ? session.username
          : session.provider === "email"
            ? ""
            : `@${String(session.username || expectedHandle).replace(/^@/, "")}`;
        setBanner(
          claimRoot,
          manualReview ? "warn" : "ok",
          manualReview
            ? MANUAL_REVIEW_COPY
            : signedIn
              ? `Signed in as ${signedIn}. You can edit this profile.`
              : "Signed in. You can edit this profile.",
        );
      } else {
        setBanner(claimRoot, "err", `Sign-in finished, but this browser is not verified as ${activeSpeakerName} yet.`);
      }
      stripClaimQueryParams();
      if (freshOauthReturn) showClaimPending(session);
      if (editRequested && verified && pageClaimed) openEditor();
      return;
    }

    if (claim === "mismatch") {
      const other = queryUser || sanitizeIdentity(session.username) || "another account";
      const usedProvider = provider || session.provider || "x";
      setBanner(
        claimRoot,
        "err",
        usedProvider === "linkedin"
          ? `Signed in as ${other}, which doesn't match the LinkedIn profile listed for ${activeSpeakerName}. Please sign in with the matching LinkedIn account or use X.`
          : `Signed in as @${String(other).replace(/^@/, "")}, which doesn't match the X profile listed for ${activeSpeakerName}. Please sign in with the matching X account or use LinkedIn.`,
      );
      stripClaimQueryParams();
      return;
    }

    if (claim === "setup-needed") {
      const usedProvider = provider || "x";
      const envName =
        usedProvider === "linkedin"
          ? "LINKEDIN_OAUTH_CLIENT_ID or LINKEDIN_CLIENT_ID"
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
  document.querySelector("[data-claim-edit]")?.addEventListener("click", openEditor);
  retryBtn?.addEventListener("click", openChooser);
  magicOpenBtn?.addEventListener("click", openMagicDialog);
  magicDialog?.querySelector("[data-magic-close]")?.addEventListener("click", closeMagicDialog);
  magicDialog?.querySelector("[data-magic-oauth]")?.addEventListener("click", () => {
    closeDialogElement(magicDialog);
    openChooser();
  });
  magicDialog?.addEventListener("click", (event) => {
    if (event.target === magicDialog) closeMagicDialog();
  });
  magicDialog?.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeMagicDialog();
  });
  magicForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = magicDialog.querySelector("[data-magic-status]");
    const submit = magicForm.querySelector("[data-magic-submit]");
    const email = String(magicForm.querySelector("[data-magic-email]")?.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus(status, "err", "Enter a valid email address.");
      return;
    }
    if (submit) {
      submit.disabled = true;
      submit.textContent = "Sending…";
    }
    setStatus(status, "", "");
    try {
      const response = await fetch("/api/oauth-callback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "request_magic_link",
          slug: pageSlug,
          email,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        showMagicConfirmation(result.message || MAGIC_LINK_SENT);
        return;
      }
      const message = response.status === 400 && result.error
        ? result.error
        : "We couldn't send a sign-in link right now. Please try again.";
      setStatus(status, "err", message);
    } catch {
      setStatus(status, "err", "We couldn't send a sign-in link right now. Please try again.");
    }
    if (submit) {
      submit.disabled = false;
      submit.textContent = "Send sign-in link";
    }
  });
  form?.addEventListener("change", async (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.matches("[data-claim-photo-source], [data-claim-social-url], [data-claim-social-platform]")) {
      syncPhotoSources();
    }
    if (target?.matches("[data-claim-photo-file]")) {
      const input = target;
      const file = input.files?.[0];
      const status = dialog.querySelector("[data-claim-status]");
      if (!file) return;
      if (!PHOTO_UPLOAD_TYPES.has(file.type)) {
        photoUploadDataUrl = "";
        input.value = "";
        setStatus(status, "err", "Upload a JPEG, PNG, or WebP photo.");
        return;
      }
      try {
        photoUploadDataUrl = await compressPhotoFile(file);
        showPhotoPreview(photoUploadDataUrl);
        setStatus(status, "", "");
      } catch {
        photoUploadDataUrl = "";
        setStatus(status, "err", "That photo could not be read. Try another JPEG, PNG, or WebP file.");
      }
    }
  });
  form?.addEventListener("input", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.matches("[data-claim-social-url], [data-claim-social-platform]")) syncPhotoSources();
  });
  bookingOpenBtn?.addEventListener("click", openBookingDialog);
  bookingCloseBtn?.addEventListener("click", closeBookingDialog);
  closeBtn?.addEventListener("click", closeDialog);
  chooserCloseBtn?.addEventListener("click", closeChooser);
  bookingDialog?.addEventListener("click", (event) => {
    if (event.target === bookingDialog) closeBookingDialog();
  });
  bookingDialog?.addEventListener("cancel", (event) => {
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
    clearClaimPendingFlag();
    clearPreview();
    clearSpeakerStorage();
    window.location.assign(`/speakers/${pageSlug}`);
  });

  form?.querySelector("[data-claim-fee-type]")?.addEventListener("change", () => syncFeeFields(form));
  form?.querySelector("[data-claim-fee-type]")?.addEventListener("input", () => syncFeeFields(form));
  form?.querySelector("[data-claim-travel]")?.addEventListener("change", () => syncTravelBreakdown(form));
  form?.querySelector("[data-claim-same-booking-email]")?.addEventListener("change", () => syncSameBookingEmail(form));
  form?.querySelector("[data-claim-account-email]")?.addEventListener("input", () => {
    if (form.querySelector("[data-claim-same-booking-email]")?.checked) syncSameBookingEmail(form);
  });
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
      return;
    }
    const addSocial = target?.closest("[data-claim-social-add]");
    if (addSocial) {
      event.preventDefault();
      addSocialRow(form);
      syncPhotoSources();
      return;
    }
    const removeSocial = target?.closest("[data-claim-social-remove]");
    if (removeSocial) {
      event.preventDefault();
      removeSocialRow(form, removeSocial);
      syncPhotoSources();
      return;
    }
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = dialog.querySelector("[data-claim-status]");
    const submit = form.querySelector("[data-claim-submit]");
    const honey = form.querySelector("[name=_gotcha]");
    if (honey?.value) {
      honey.value = "";
      setStatus(status, "err", "Something interrupted the save. Please click Save booking details again.");
      return;
    }
    if (!verified) {
      setStatus(status, "err", `Sign in as ${activeSpeakerName} before saving.`);
      return;
    }
    const socialError = socialLinkError(collectSocialLinks(form));
    if (socialError) {
      setStatus(status, "err", socialError);
      return;
    }
    const data = readForm(form, fallbackBio, fallbackSocials);
    data.socialLinks = normalizeSocialLinks(collectSocialLinks(form), {
      requireUrls: true,
      handle: expectedHandle,
    });
    if (!data.headline) {
      setStatus(status, "err", "Add a short speaking headline.");
      return;
    }
    if (!form.querySelectorAll('input[name="formats"]:checked').length) {
      setStatus(status, "err", "Select at least one speaking format.");
      return;
    }
    if (!isValidEmail(data.accountEmail)) {
      setStatus(status, "err", "Enter a valid account email.");
      return;
    }
    if (data.bookingEmail && !isValidEmail(data.bookingEmail)) {
      setStatus(status, "err", "Enter a valid public booking email.");
      return;
    }
    if (!data.bio) {
      setStatus(status, "err", "Add a short bio.");
      return;
    }
    const photoSource = selectedPhotoSyncSource();
    if (form.querySelector('[data-claim-photo-source][value="upload"]')?.checked && !photoUploadDataUrl) {
      setStatus(status, "err", "Choose a JPEG, PNG, or WebP photo to upload.");
      return;
    }

    if (submit) {
      submit.disabled = true;
      submit.textContent = "Saving…";
    }
    setStatus(status, "", "");

    const payload = {
      speakerSlug: root.dataset.speakerSlug || pageSlug,
      xHandle: expectedHandle,
      headline: data.headline,
      formats: data.formats,
      travelCovered: data.travelCovered,
      flightCovered: data.flightCovered,
      hotelCovered: data.hotelCovered,
      travelBreakdown: data.travelBreakdown,
      feeType: data.feeType,
      feeAmount: data.feeAmount,
      accountEmail: data.accountEmail,
      bookingEmail: data.bookingEmail,
      useSameBookingEmail: Boolean(data.useSameBookingEmail),
      contactEmail: data.bookingEmail || data.accountEmail,
      bio: data.bio,
      missedPastConferences: data.missedPastConferences,
      open_to_moderating: Boolean(data.openToModerating),
      social_links: data.socialLinks,
      photoSyncSource: photoSource,
      ...(photoSource === "upload" ? { photoUploadDataUrl } : {}),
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
    renderCard(root, preview, true, fallbackBio, originalSocialHtml);
    const review = form.querySelector("[data-claim-review]");
    if (review) review.hidden = !data.missedPastConferences;
    setStatus(status, "", "");
    if (submit) {
      submit.disabled = false;
      submit.textContent = "Save booking details";
    }
    resetPhotoSync();
    showClaimConfirmation();
  });

  dialog.querySelector("[data-claim-done]")?.addEventListener("click", closeDialog);
  dialog.querySelector("[data-claim-pending-done]")?.addEventListener("click", closeDialog);
  dialog.querySelector("[data-claim-pending-saved-done]")?.addEventListener("click", closeDialog);
  dialog.querySelector("[data-claim-pending-email-form]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const pending = dialog.querySelector("[data-claim-pending]");
    const status = pending?.querySelector("[data-claim-pending-status]");
    const saveBtn = pending?.querySelector("[data-claim-pending-save]");
    const email = String(pending?.querySelector("[data-claim-pending-email]")?.value || "").trim();
    if (!isValidEmail(email)) {
      setStatus(status, "err", "Enter a valid account email.");
      return;
    }
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
    }
    setStatus(status, "", "");
    try {
      const response = await fetch("/api/speaker-claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "set_account_email",
          slug: pageSlug,
          accountEmail: email,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) {
        throw new Error(result.error || "Please check the email and try again.");
      }
      const formEl = pending?.querySelector("[data-claim-pending-email-form]");
      const saved = pending?.querySelector("[data-claim-pending-saved]");
      const savedDone = pending?.querySelector("[data-claim-pending-saved-done]");
      if (formEl) formEl.hidden = true;
      if (saved) {
        saved.hidden = false;
        saved.textContent = result.message || CLAIM_EMAIL_SAVED_COPY;
      }
      if (savedDone) savedDone.hidden = false;
      savedDone?.focus?.({ preventScroll: true });
    } catch (error) {
      setStatus(status, "err", error.message || "Something went wrong. Please try again.");
    }
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save email";
    }
  });

  bookingForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!bookingEnabled || !bookingDialog) return;
    const status = bookingDialog.querySelector("[data-booking-status]");
    const submit = bookingForm.querySelector("[data-booking-submit]");
    const honey = bookingForm.querySelector("[name=_gotcha], [name=website_confirm]");
    if (honey?.value) {
      setStatus(status, "ok", "Thanks — your booking request was sent.");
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
      const speakerSlug = bookingForm.querySelector("[name=speaker_slug]")?.value || pageSlug;
      const speakerName = bookingForm.querySelector("[name=speaker_name]")?.value || activeSpeakerName;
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
    preview = {
      ...activeDefaults,
      formats: [...activeDefaults.formats],
      bio: fallbackBio,
      missedPastConferences: "",
      openToModerating: false,
      socialLinks: fallbackSocials,
    };
    usingPreview = false;
    renderCard(root, preview, false, fallbackBio, originalSocialHtml);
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
