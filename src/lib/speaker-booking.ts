import claimedSpeakersJson from "../data/claimed-speakers.json";

export { SPEAKER_BOOKING_ENABLED } from "./config";

export type SpeakerBookingPilot = {
  /** Profile is already verified. Hides the public "Claim this profile" button. */
  claimed?: boolean;
  /** Offer the existing X / LinkedIn chooser from the email sign-in modal. */
  oauth?: boolean;
};

export type ClaimedSpeakerProfile = {
  slug: string;
  name: string;
  claimed?: boolean;
  oauth?: boolean;
  verificationStatus?: string;
  headline?: string;
  bio?: string;
  formats?: string[];
  open_to_moderating?: boolean;
  travelCovered?: string;
  flightCovered?: string;
  hotelCovered?: string;
  travelBreakdown?: string | boolean;
  feeType?: string;
  feeAmount?: string;
  social_links?: Array<{ platform: string; url: string }>;
  missedPastConferences?: string;
  photoSyncSource?: string;
  /** Public booking contact. Never store accountEmail or other private sign-in addresses here. */
  bookingEmail?: string;
};

const claimedSpeakers = claimedSpeakersJson as Record<string, ClaimedSpeakerProfile & {
  accountEmail?: string;
  contactEmail?: string;
  email?: string;
}>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function publicBookingEmail(value: unknown) {
  const email = String(value ?? "").trim();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return "";
  return email;
}

const claimedPilots = Object.fromEntries(
  Object.entries(claimedSpeakers)
    .filter(([, profile]) => profile?.claimed)
    .map(([slug, profile]) => [slug, { claimed: true, oauth: profile.oauth !== false }]),
) as Record<string, SpeakerBookingPilot>;

/** Claimed speaker profiles. Every other speaker page can be claimed. */
export const SPEAKER_BOOKING_PILOTS: Record<string, SpeakerBookingPilot> = {
  "sharon-dow": { claimed: true, oauth: false },
  ...claimedPilots,
};

export function speakerBookingPilot(slug: string) {
  return SPEAKER_BOOKING_PILOTS[slug] || null;
}

export function claimedSpeakerProfile(slug: string) {
  const profile = claimedSpeakers[slug];
  if (!profile?.claimed) return null;
  const publicProfile = { ...profile };
  delete publicProfile.accountEmail;
  delete publicProfile.contactEmail;
  delete publicProfile.email;
  const safeBookingEmail = publicBookingEmail(profile.bookingEmail);
  if (safeBookingEmail) publicProfile.bookingEmail = safeBookingEmail;
  else delete publicProfile.bookingEmail;
  return publicProfile;
}
