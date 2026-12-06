import { PrismaClient } from "@prisma/client";

// One PrismaClient per process. In dev, Next.js hot-reloads modules, so we
// stash the client on globalThis to avoid opening a new pool on every reload.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
