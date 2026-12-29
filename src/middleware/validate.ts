import type { RequestHandler } from "express";
import { type ZodTypeAny, z } from "zod";
import { ValidationError } from "../errors/AppError.js";

export function validate<T extends ZodTypeAny>(schema: T): RequestHandler {
  return (req, res, next) => {
    const parsed = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });
    if (!parsed.success) {
      next(
        new ValidationError(
          "Request validation failed",
          parsed.error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          }))
        )
      );
      return;
    }
    res.locals.input = parsed.data as z.infer<T>;
    next();
  };
}
