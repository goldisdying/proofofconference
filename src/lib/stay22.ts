import { isUpcoming, type Conference } from "./conferences";

const STAY22_AID = "stackerllc";
const STAY22_ALLEZ_ROAM = "https://www.stay22.com/allez/roam";

const TBA_VENUE = /^(tba|tbd|to be announced|venue details coming soon|coming soon|n\/?a)$/i;

function isOnlineOnly(conf: Conference) {
  return conf.format === "Online" || conf.city === "Online";
}

function isTbaVenue(venue: string) {
  return !venue || TBA_VENUE.test(venue) || /^live online\b/i.test(venue);
}

function addUtcDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function isIsoDate(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

/** Stay22 splits campaign IDs on hyphens, so keep the slug as one underscore token. */
export function stay22Campaign(slug: string) {
  return slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function hotelsNearVenueAddress(conf: Conference) {
  const venue = (conf.venue || "").trim();
  const city = (conf.city || "").trim();
  const state = (conf.state || "").trim();
  const country = (conf.country || "").trim();
  const parts: string[] = [];

  // City-level search is more reliable than venue names, which Stay22 often maps to the wrong landmark.
  if (city && city !== "Online") parts.push(city);
  else if (!isTbaVenue(venue)) parts.push(venue);
  if (state) parts.push(state);
  if (country) parts.push(country);

  return parts.join(", ");
}

export type ConferenceHotelCta = {
  url: string;
  label: string;
  sponsored: boolean;
};

const DEFAULT_HOTEL_LABEL = "Hotels near the venue";
const SOVEREIGN_SUMMIT_HOTEL_URL = "https://thesovereignsummit.com/hotel";
const SOVEREIGN_SUMMIT_HOTEL_LABEL = "Exclusive hotel room rate";

function isHttpUrl(value: string) {
  return /^https?:\/\//i.test(value);
}

/** The Sovereign Summit editions only — not similarly named events such as Sovereignty Summit NZ. */
export function isTheSovereignSummit(conf: Conference) {
  const slug = (conf.slug || "").trim().toLowerCase();
  const name = (conf.name || "").trim();
  return slug === "the-sovereign-summit" || slug.startsWith("the-sovereign-summit-") || /^the sovereign summit\b/i.test(name);
}

function hotelOverride(conf: Conference): ConferenceHotelCta | null {
  const customUrl = (conf.hotelUrl || "").trim();
  if (customUrl && isHttpUrl(customUrl)) {
    return {
      url: customUrl,
      label: (conf.hotelLabel || "").trim() || (isTheSovereignSummit(conf) ? SOVEREIGN_SUMMIT_HOTEL_LABEL : "Hotel rooms"),
      sponsored: false,
    };
  }
  if (isTheSovereignSummit(conf)) {
    return {
      url: SOVEREIGN_SUMMIT_HOTEL_URL,
      label: (conf.hotelLabel || "").trim() || SOVEREIGN_SUMMIT_HOTEL_LABEL,
      sponsored: false,
    };
  }
  return null;
}

export function conferenceHotelCta(conf: Conference): ConferenceHotelCta | null {
  if (!isUpcoming(conf) || isOnlineOnly(conf)) return null;

  const override = hotelOverride(conf);
  if (override) return override;

  const url = hotelsNearVenueUrl(conf);
  if (!url) return null;
  return { url, label: DEFAULT_HOTEL_LABEL, sponsored: true };
}

export function hotelsNearVenueUrl(conf: Conference) {
  if (!isUpcoming(conf) || isOnlineOnly(conf)) return null;

  const address = hotelsNearVenueAddress(conf);
  if (!address) return null;

  const params = new URLSearchParams();
  params.set("aid", STAY22_AID);
  params.set("address", address);

  // Day-level dates only: month/season/year windows would search stays that are too long to be useful.
  if (conf.datePrecision === "day" && isIsoDate(conf.startDate)) {
    const checkin = addUtcDays(conf.startDate, -1);
    const checkoutBase = isIsoDate(conf.endDate) ? conf.endDate : conf.startDate;
    const checkout = addUtcDays(checkoutBase, 1);
    if (checkin) params.set("checkin", checkin);
    if (checkout) params.set("checkout", checkout);
  }

  const campaign = stay22Campaign(conf.slug);
  if (campaign) params.set("campaign", campaign);

  return `${STAY22_ALLEZ_ROAM}?${params.toString()}`;
}
