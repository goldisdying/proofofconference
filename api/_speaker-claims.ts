import { profileFor, speakerBySlug } from "../src/lib/speakers.js";
import { normalizeLinkedInUrl, normalizeXUrl } from "../src/lib/speaker-socials.js";
import {
  evaluateLinkedInClaim,
  evaluateXClaim,
  linkedinSlugFromUrl,
  normalizeXHandle,
  type ClaimDecision,
  type ClaimTarget,
} from "../src/lib/speaker-claim-match.js";

export function isKnownSpeakerSlug(slug: string) {
  return Boolean(speakerBySlug(slug));
}

export function claimTarget(slug: string): ClaimTarget | null {
  const speaker = speakerBySlug(slug);
  if (!speaker) return null;
  const profile = profileFor(speaker.slug) || profileFor(speaker.name);
  const xHandle = normalizeXHandle(profile?.xHandle || normalizeXUrl(profile));
  const linkedinUrl = normalizeLinkedInUrl(profile?.linkedin) || (
    profile?.website && /linkedin\.com/i.test(profile.website) ? normalizeLinkedInUrl(profile.website) : ""
  );
  return {
    slug: speaker.slug,
    name: profile?.name || speaker.name,
    xHandle,
    linkedinSlug: linkedinSlugFromUrl(linkedinUrl),
    linkedinUrl,
  };
}

export function decisionForSession(session: {
  slug: string;
  provider: string;
  username: string;
  oauthSlug?: string;
}): ClaimDecision {
  const target = claimTarget(session.slug);
  if (session.provider === "email") {
    return {
      outcome: "verified",
      verificationStatus: "verified_handle_match",
      authHandle: session.username,
      matchedProfileHandle: target?.xHandle || "",
      speakerName: target?.name || session.slug,
    };
  }
  if (session.provider === "linkedin") {
    const username = session.username;
    return evaluateLinkedInClaim(target, {
      name: username.includes("@") ? "" : username,
      email: username.includes("@") ? username : "",
      username,
      linkedinSlug: session.oauthSlug || "",
    });
  }
  return evaluateXClaim(target, session.username);
}

export function mismatchMessage(decision: ClaimDecision, provider: string) {
  if (provider === "linkedin") {
    const who = decision.authHandle || "that account";
    return `Signed in as ${who}, which doesn't match the LinkedIn profile listed for ${decision.speakerName}. Please sign in with the matching LinkedIn account or use X.`;
  }
  const handle = decision.authHandle || "that account";
  return `Signed in as @${handle.replace(/^@/, "")}, which doesn't match the X profile listed for ${decision.speakerName}. Please sign in with the matching X account or use LinkedIn.`;
}
