import { runNodeHandler } from "./_form-utils.js";
import {
  MISMATCH_COOKIE,
  OAUTH_COOKIE,
  SESSION_COOKIE,
  clearCookieHeader,
  jsonWithCookies,
} from "./_x-oauth.js";

export async function POST(request: Request) {
  return jsonWithCookies(200, { ok: true }, [
    clearCookieHeader(request, SESSION_COOKIE),
    clearCookieHeader(request, OAUTH_COOKIE),
    clearCookieHeader(request, MISMATCH_COOKIE),
  ]);
}

export async function GET(request: Request) {
  return POST(request);
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "POST" || req.method === "GET") return POST(req);
    return jsonWithCookies(405, { ok: false, error: "Use POST to sign out." });
  }
  const method = String(req.method || "GET").toUpperCase();
  await runNodeHandler(req, res, method === "POST" || method === "GET" ? POST : GET);
}
