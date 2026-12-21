import { methodNotAllowed, runNodeHandler } from "./_form-utils.js";
import {
  BOOKING_CHOICES,
  confirmationPage,
  htmlResponse,
  notifyBookingWebhook,
  speakerFirstName,
  verifyBookingToken,
} from "./_booking-response-utils.js";

export async function HEAD() {
  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";
  const verified = verifyBookingToken(token);

  if (!verified.ok) {
    const expired = verified.reason === "expired";
    return htmlResponse(
      expired ? 410 : 400,
      confirmationPage({
        title: expired ? "Link expired | Proof of Conference" : "Link unavailable | Proof of Conference",
        heading: expired ? "This response link has expired" : "This response link is invalid",
        body: expired
          ? "Booking reply links stay active for 30 days. Ask the organizer to send a fresh request if you still want to respond."
          : "The reply link is missing, incomplete, or no longer valid. Open the original booking email and try the button again.",
        tone: "error",
      }),
    );
  }

  const payload = verified.payload;
  const choice = BOOKING_CHOICES[payload.choice];

  try {
    await notifyBookingWebhook({
      type: "booking_response",
      form_type: "booking_response",
      submittedAt: new Date().toISOString(),
      requestId: payload.requestId,
      speakerSlug: payload.speakerSlug,
      speakerName: payload.speakerName,
      organizerName: payload.organizerName,
      organizerEmail: payload.organizerEmail,
      eventName: payload.eventName,
      choice: payload.choice,
      choiceLabel: choice.label,
    });
  } catch (error) {
    return htmlResponse(
      error.status || 502,
      confirmationPage({
        title: "Could not record response | Proof of Conference",
        heading: "We couldn't record that response",
        body: "Please tap the same button again in a moment. If it keeps failing, reply to the original booking email.",
        tone: "error",
      }),
    );
  }

  const firstName = speakerFirstName(payload.speakerName);
  return htmlResponse(
    200,
    confirmationPage({
      title: "Response recorded | Proof of Conference",
      heading: choice.confirmation(firstName, payload.eventName),
      body: `Your reply was recorded as “${choice.label}” for ${payload.eventName}.`,
    }),
  );
}

export default async function handler(req, res) {
  if (typeof Request !== "undefined" && req instanceof Request) {
    if (req.method === "HEAD") return HEAD();
    if (req.method === "GET") return GET(req);
    return methodNotAllowed();
  }
  const method = String(req.method || "GET").toUpperCase();
  const webHandler = method === "HEAD" ? HEAD : method === "GET" ? GET : async () => methodNotAllowed();
  await runNodeHandler(req, res, webHandler);
}
