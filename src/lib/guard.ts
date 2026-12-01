import { NextResponse } from 'next/server';
import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { verifyToken } from '@/lib/auth';

export type Permission = 'dashboard' | 'search' | 'materials' | 'import';

export function hasPermission(user: Pick<User, 'role' | 'permissions'>, permission: Permission): boolean {
  if (user.role === 'Admin') return true;
  if (user.role !== 'User' || !user.permissions) return false;
  try {
    const perms = Array.isArray(user.permissions)
      ? user.permissions
      : JSON.parse(user.permissions as unknown as string);
    return Array.isArray(perms) && perms.includes(permission);
  } catch {
    return false;
  }
}

type GuardResult = { user: User; error?: undefined } | { user?: undefined; error: NextResponse };

export const ALL_PERMISSIONS: Permission[] = ['dashboard', 'search', 'materials', 'import'];

/**
 * Xác thực Bearer token, nạp user từ CSDL, chặn tài khoản bị khóa
 * và (tùy chọn) kiểm tra quyền chi tiết. Truyền mảng = cần ÍT NHẤT MỘT quyền trong mảng.
 */
export async function requireUser(request: Request, permission?: Permission | Permission[]): Promise<GuardResult> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: NextResponse.json({ detail: 'Not authenticated' }, { status: 401 }) };
  }
  const decoded = verifyToken(authHeader.slice('Bearer '.length));
  if (!decoded || typeof decoded.sub !== 'string') {
    return { error: NextResponse.json({ detail: 'Invalid token' }, { status: 401 }) };
  }

  const user = await prisma.user.findUnique({ where: { username: decoded.sub } });
  if (!user || user.is_active === false) {
    return { error: NextResponse.json({ detail: 'User not found or inactive' }, { status: 401 }) };
  }

  if (permission) {
    const anyOf = Array.isArray(permission) ? permission : [permission];
    if (!anyOf.some((p) => hasPermission(user, p))) {
      return {
        error: NextResponse.json({ detail: `Access denied: requires ${anyOf.join(' or ')} permission` }, { status: 403 }),
      };
    }
  }

  return { user };
}

/** Như requireUser nhưng chỉ cho vai trò Admin. */
export async function requireAdmin(request: Request): Promise<GuardResult> {
  const auth = await requireUser(request);
  if (auth.error) return auth;
  if (auth.user.role !== 'Admin') {
    return { error: NextResponse.json({ detail: 'Admin access required' }, { status: 403 }) };
  }
  return auth;
}

/** Bỏ password_hash trước khi trả user về client. */
export function publicUser<T extends { password_hash?: string }>(user: T): Omit<T, 'password_hash'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password_hash, ...rest } = user;
  return rest;
}
