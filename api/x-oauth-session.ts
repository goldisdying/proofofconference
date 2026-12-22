import { runNodeHandler } from "./_form-utils.js";
import {
  MISMATCH_COOKIE,
  jsonWithCookies,
  oauthConfigured,
  parseCookies,
  readSession,
  readSignedPayload,
  sanitizeIdentity,
  sanitizeUsername,
} from "./_x-oauth.js";
import { xaiModerationConfigured } from "./_xai-moderation.js";

export async function GET(request: Request) {
  const session = readSession(request);
  const mismatch = readSignedPayload(parseCookies(request)[MISMATCH_COOKIE]);
  const mismatchUsername = sanitizeIdentity(mismatch?.username) || sanitizeUsername(mismatch?.username);
  return jsonWithCookies(200, {
    authenticated: Boolean(session),
    matched: Boolean(session?.matched),
    username: session?.username || mismatchUsername || undefined,
    provider: session?.provider || (typeof mismatch?.provider === "string" ? mismatch.provider : undefined),
    slug: session?.slug,
    verificationStatus: session?.verificationStatus || "",
    accountEmail: session?.accountEmail || undefined,
    oauthConfigured: oauthConfigured(),
    photoUploadEnabled: xaiModerationConfigured(),
  });
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    return GET(req);
  }
  await runNodeHandler(req, res, GET);
}
