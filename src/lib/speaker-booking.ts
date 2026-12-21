export { SPEAKER_BOOKING_ENABLED } from "./config";

export type SpeakerBookingPilot = {
  /** Profile is already verified. Hides the public "Claim this profile" button. */
  claimed?: boolean;
  /** Offer the existing X / LinkedIn chooser from the email sign-in modal. */
  oauth?: boolean;
};

/** Pilot speaker profiles only. Every other speaker page stays unchanged. */
export const SPEAKER_BOOKING_PILOTS: Record<string, SpeakerBookingPilot> = {
  "neil-jacobs": { claimed: true, oauth: true },
  "sharon-dow": { claimed: true, oauth: false },
};

export function speakerBookingPilot(slug: string) {
  return SPEAKER_BOOKING_PILOTS[slug] || null;
}
