export { SPEAKER_BOOKING_ENABLED } from "./config";

export type SpeakerBookingPilot = {
  /** Profile is already verified. Hides the public "Claim this profile" button. */
  claimed?: boolean;
  /** Offer the existing X / LinkedIn chooser from the email sign-in modal. */
  oauth?: boolean;
};

/** Claimed speaker profiles. Every other speaker page can be claimed. */
export const SPEAKER_BOOKING_PILOTS: Record<string, SpeakerBookingPilot> = {
  "sharon-dow": { claimed: true, oauth: false },
};

export function speakerBookingPilot(slug: string) {
  return SPEAKER_BOOKING_PILOTS[slug] || null;
}
