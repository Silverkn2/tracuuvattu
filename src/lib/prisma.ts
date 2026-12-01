import { PrismaClient } from '@prisma/client';

// Một PrismaClient duy nhất cho toàn app (tránh cạn kết nối khi dev reload / serverless).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
