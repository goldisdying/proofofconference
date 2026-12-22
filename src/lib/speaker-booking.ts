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
};

const claimedSpeakers = claimedSpeakersJson as Record<string, ClaimedSpeakerProfile>;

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
  return profile?.claimed ? profile : null;
}
