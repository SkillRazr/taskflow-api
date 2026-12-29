import { randomUUID } from "node:crypto";
import { ConflictError } from "../errors/AppError.js";
import type { UserRole } from "../auth/token.js";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
}

export interface UserStore {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(input: {
    email: string;
    name: string;
    passwordHash: string;
    role?: UserRole;
  }): Promise<UserRecord>;
}

export class InMemoryUserStore implements UserStore {
  private readonly byEmail = new Map<string, UserRecord>();

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.byEmail.get(email.trim().toLowerCase()) ?? null;
  }

  async create(input: {
    email: string;
    name: string;
    passwordHash: string;
    role?: UserRole;
  }): Promise<UserRecord> {
    const email = input.email.trim().toLowerCase();
    if (this.byEmail.has(email)) {
      throw new ConflictError("An account with that email already exists");
    }
    const user: UserRecord = {
      id: randomUUID(),
      email,
      name: input.name.trim(),
      role: input.role ?? "member",
      passwordHash: input.passwordHash,
    };
    this.byEmail.set(email, user);
    return user;
  }
}
