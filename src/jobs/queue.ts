import { randomUUID } from "node:crypto";

export interface Job<T = unknown> {
  id: string;
  type: string;
  payload: T;
  attempts: number;
}

export interface DeadLetterJob<T = unknown> extends Job<T> {
  lastError: string;
  failedAt: string;
}

export class JobQueue<T = unknown> {
  private readonly pending: Array<Job<T>> = [];
  readonly deadLetters: Array<DeadLetterJob<T>> = [];

  constructor(
    private readonly handler: (job: Job<T>) => Promise<void>,
    private readonly maxAttempts = 3
  ) {}

  enqueue(type: string, payload: T): Job<T> {
    const job: Job<T> = {
      id: randomUUID(),
      type,
      payload,
      attempts: 0,
    };
    this.pending.push(job);
    return job;
  }

  get size(): number {
    return this.pending.length;
  }

  async drain(): Promise<{ succeeded: number; deadLettered: number }> {
    let succeeded = 0;
    let deadLettered = 0;

    while (this.pending.length > 0) {
      const job = this.pending.shift()!;
      job.attempts += 1;
      try {
        await this.handler(job);
        succeeded += 1;
      } catch (err) {
        if (job.attempts < this.maxAttempts) {
          this.pending.push(job);
        } else {
          this.deadLetters.push({
            ...job,
            lastError: err instanceof Error ? err.message : String(err),
            failedAt: new Date().toISOString(),
          });
          deadLettered += 1;
        }
      }
    }

    return { succeeded, deadLettered };
  }
}
