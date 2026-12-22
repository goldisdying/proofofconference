import { runNodeHandler, wantsHtml } from "./_form-utils.js";
import {
  MISMATCH_COOKIE,
  OAUTH_COOKIE,
  SESSION_COOKIE,
  clearCookieHeader,
  jsonWithCookies,
} from "./_x-oauth.js";

function clearCookies(request: Request) {
  return [
    clearCookieHeader(request, SESSION_COOKIE),
    clearCookieHeader(request, OAUTH_COOKIE),
    clearCookieHeader(request, MISMATCH_COOKIE),
  ];
}

export async function POST(request: Request) {
  return jsonWithCookies(200, { ok: true }, clearCookies(request));
}

export async function GET(request: Request) {
  if (!wantsHtml(request)) return POST(request);
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  for (const cookie of clearCookies(request)) headers.append("Set-Cookie", cookie);
  return new Response(signedOutPage(), { status: 200, headers });
}

function methodNotAllowed() {
  return jsonWithCookies(405, { ok: false, error: "Use POST to sign out." });
}

export default async function handler(req: any, res?: any) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "POST") return POST(req);
    if (req.method === "GET") return GET(req);
    return methodNotAllowed();
  }
  const method = String(req.method || "GET").toUpperCase();
  const webHandler = method === "POST" ? POST : method === "GET" ? GET : methodNotAllowed;
  await runNodeHandler(req, res, webHandler);
}

function signedOutPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Signed out | Proof of Conference</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #070707; color: #f6f1e8; font-family: "Plus Jakarta Sans", system-ui, sans-serif; }
    main { width: min(92vw, 420px); padding: 28px 24px; border: 1px solid #262626; border-radius: 18px; background: #101010; }
    h1 { margin: 0 0 10px; font-size: 1.6rem; }
    p { margin: 0 0 18px; color: #a39b90; line-height: 1.5; }
    a { color: #ffb347; font-weight: 700; }
  </style>
</head>
<body>
  <main>
    <h1>Signed out</h1>
    <p>You are signed out of your speaker profile.</p>
    <p><a href="/">Home</a> · <a href="/speakers">Speakers</a></p>
  </main>
  <script>
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key && (key.indexOf("poc-speaker-owner-device:") === 0 || key.indexOf("poc-speaker-booking-pilot:") === 0)) keys.push(key);
      }
      for (var j = 0; j < keys.length; j++) localStorage.removeItem(keys[j]);
    } catch (error) {}
  </script>
</body>
</html>`;
}
