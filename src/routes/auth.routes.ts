import { Router } from "express";
import { z } from "zod";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { signJwt } from "../auth/token.js";
import { AppError } from "../errors/AppError.js";
import { validate } from "../middleware/validate.js";
import type { UserStore } from "../store/userStore.js";

const RegisterSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    name: z.string().trim().min(1).max(80),
    password: z.string().min(8).max(128),
  }),
  query: z.object({}),
  params: z.object({}),
});

const LoginSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    password: z.string().min(1).max(128),
  }),
  query: z.object({}),
  params: z.object({}),
});

export function createAuthRouter(users: UserStore, jwtSecret: string) {
  const router = Router();

  router.post("/register", validate(RegisterSchema), async (_req, res) => {
    const { body } = res.locals.input;
    const passwordHash = await hashPassword(body.password);
    // Role is assigned server-side so signup payloads can never self-escalate.
    const user = await users.create({
      email: body.email,
      name: body.name,
      passwordHash,
      role: "member",
    });
    const token = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      jwtSecret
    );
    res.status(201).json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token,
    });
  });

  router.post("/login", validate(LoginSchema), async (_req, res) => {
    const { body } = res.locals.input;
    const user = await users.findByEmail(body.email);
    const ok = user
      ? await verifyPassword(body.password, user.passwordHash)
      : false;
    if (!user || !ok) {
      throw new AppError(401, "invalid_credentials", "Invalid email or password");
    }
    const token = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      jwtSecret
    );
    res.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token,
    });
  });

  return router;
}
