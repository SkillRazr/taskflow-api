import "dotenv/config";
import { z } from "zod";

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    APP_NAME: z.string().min(1).default("taskflow-api"),
    DATABASE_URL: z.string().url(),
    JWT_SECRET: z.string().min(16).default("dev-jwt-secret-change-me"),
    WEBHOOK_SECRET: z.string().min(8).default("dev-webhook-secret"),
    CORS_ORIGINS: z.string().default(""),
  })
  .superRefine((val, ctx) => {
    if (
      val.NODE_ENV === "production" &&
      val.JWT_SECRET === "dev-jwt-secret-change-me"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["JWT_SECRET"],
        message: "JWT_SECRET must be set explicitly in production",
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(
  source: Record<string, string | undefined> = process.env
): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}
