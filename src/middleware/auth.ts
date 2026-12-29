import type { RequestHandler } from "express";
import { verifyJwt, type JwtClaims, type UserRole } from "../auth/token.js";
import { AppError } from "../errors/AppError.js";

export function requireAuth(jwtSecret: string): RequestHandler {
  return (req, res, next) => {
    const header = req.header("authorization");
    if (!header || !header.startsWith("Bearer ")) {
      next(new AppError(401, "unauthorized", "Authentication required"));
      return;
    }
    const token = header.slice("Bearer ".length).trim();
    const claims = verifyJwt(token, jwtSecret);
    res.locals.user = claims;
    next();
  };
}

export function requireRole(...allowed: UserRole[]): RequestHandler {
  return (_req, res, next) => {
    const user = res.locals.user as JwtClaims | undefined;
    if (!user) {
      next(new AppError(401, "unauthorized", "Authentication required"));
      return;
    }
    if (!allowed.includes(user.role)) {
      next(new AppError(403, "forbidden", "Insufficient permissions"));
      return;
    }
    next();
  };
}
