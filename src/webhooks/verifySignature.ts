import { createHmac, timingSafeEqual } from "node:crypto";

export function signWebhookPayload(
  rawBody: Buffer | string,
  secret: string
): string {
  const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
  return `sha256=${digest}`;
}

export function verifyWebhookSignature(
  rawBody: Buffer,
  headerValue: string | undefined,
  secret: string
): boolean {
  if (!headerValue || !headerValue.startsWith("sha256=")) return false;
  const expected = Buffer.from(signWebhookPayload(rawBody, secret), "utf8");
  const actual = Buffer.from(headerValue, "utf8");
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}
