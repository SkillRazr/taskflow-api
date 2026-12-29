import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "../errors/AppError.js";

export type UserRole = "member" | "admin";

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

const b64url = (data: Buffer | string) =>
  Buffer.from(data).toString("base64url");

export function signJwt(
  claims: Omit<JwtClaims, "iat" | "exp">,
  secret: string,
  ttlSeconds = 900,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({ ...claims, iat: nowSeconds, exp: nowSeconds + ttlSeconds })
  );
  const sig = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function verifyJwt(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): JwtClaims {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new AppError(401, "unauthorized", "Invalid authentication token");
  }
  const [headerPart, payloadPart, sigPart] = parts;

  try {
    const header = JSON.parse(
      Buffer.from(headerPart, "base64url").toString("utf8")
    ) as { alg?: string };
    if (header.alg !== "HS256") {
      throw new Error("Unsupported alg");
    }
    const expectedSig = createHmac("sha256", secret)
      .update(`${headerPart}.${payloadPart}`)
      .digest();
    const actualSig = Buffer.from(sigPart, "base64url");
    if (
      expectedSig.length !== actualSig.length ||
      !timingSafeEqual(expectedSig, actualSig)
    ) {
      throw new Error("Signature mismatch");
    }
    const payload = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf8")
    ) as Partial<JwtClaims>;
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      (payload.role !== "member" && payload.role !== "admin") ||
      typeof payload.exp !== "number" ||
      nowSeconds >= payload.exp
    ) {
      throw new Error("Invalid or expired claims");
    }
    return payload as JwtClaims;
  } catch {
    throw new AppError(401, "unauthorized", "Invalid or expired token");
  }
}
