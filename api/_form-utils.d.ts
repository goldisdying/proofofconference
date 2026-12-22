export function json(status: number, body: unknown, extraHeaders?: Record<string, string>): Response;
export function wantsHtml(request: Request): boolean;
export function methodNotAllowed(): Response;
export function parseBody(request: Request): Promise<Record<string, unknown>>;
export function asString(value: unknown): string;
export function isValidEmail(value: unknown): boolean;
export function isTruthy(value: unknown): boolean;
export function parseXHandle(value: unknown): string;
export function deliverSubmission(options: {
  type: string;
  fields: Record<string, unknown>;
  formspreeUrl?: string;
}): Promise<{ delivered: string; submittedAt?: string }>;
export function runNodeHandler(
  req: unknown,
  res: unknown,
  webHandler: (request: Request) => Promise<Response> | Response,
): Promise<void>;
