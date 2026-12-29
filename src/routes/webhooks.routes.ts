import express, { Router } from "express";
import { AppError } from "../errors/AppError.js";
import { verifyWebhookSignature } from "../webhooks/verifySignature.js";

export function createWebhooksRouter(secret: string) {
  const router = Router();

  router.post(
    "/tasks",
    express.raw({ type: "application/json", limit: "100kb" }),
    (req, res) => {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(String(req.body ?? ""), "utf8");
      const signature = req.header("x-hub-signature-256");
      if (!verifyWebhookSignature(rawBody, signature, secret)) {
        throw new AppError(401, "invalid_signature", "Invalid webhook signature");
      }
      const event = JSON.parse(rawBody.toString("utf8")) as {
        event?: string;
      };
      res.status(200).json({ received: true, event: event.event ?? "unknown" });
    }
  );

  return router;
}
