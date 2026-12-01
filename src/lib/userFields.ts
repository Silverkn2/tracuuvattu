import { ALL_PERMISSIONS, type Permission } from '@/lib/guard';

/** Các cột user được phép trả về client (không có password_hash). */
export const USER_SELECT = {
  id: true,
  username: true,
  role: true,
  is_active: true,
  permissions: true,
  created_at: true,
} as const;

export type Role = 'Admin' | 'User';

export function parseRole(v: unknown): Role | null {
  return v === 'Admin' || v === 'User' ? v : null;
}

/** Chỉ nhận mảng các quyền đã biết (bỏ trùng). Trả null nếu không hợp lệ. */
export function parsePermissions(v: unknown): Permission[] | null {
  if (!Array.isArray(v)) return null;
  if (!v.every((p) => (ALL_PERMISSIONS as string[]).includes(p))) return null;
  return Array.from(new Set(v as Permission[]));
}
