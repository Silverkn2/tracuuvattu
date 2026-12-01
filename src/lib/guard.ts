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

/**
 * Xác thực Bearer token, nạp user từ CSDL, chặn tài khoản bị khóa
 * và (tùy chọn) kiểm tra một quyền chi tiết.
 */
export async function requireUser(request: Request, permission?: Permission): Promise<GuardResult> {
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

  if (permission && !hasPermission(user, permission)) {
    return {
      error: NextResponse.json({ detail: `Access denied: requires ${permission} permission` }, { status: 403 }),
    };
  }

  return { user };
}
