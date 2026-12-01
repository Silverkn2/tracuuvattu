import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/guard';
import { USER_SELECT, parseRole, parsePermissions } from '@/lib/userFields';

function parseId(raw: string): number | null {
  const id = parseInt(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const auth = await requireAdmin(request);
    if (auth.error) return auth.error;

    const userId = parseId(params.id);
    if (!userId) return NextResponse.json({ detail: 'Invalid id' }, { status: 400 });

    const userToUpdate = await prisma.user.findUnique({ where: { id: userId } });
    if (!userToUpdate) {
      return NextResponse.json({ detail: 'User not found' }, { status: 404 });
    }

    const data = await request.json();
    const updateData: Prisma.UserUpdateInput = {};

    if (data.role !== undefined) {
      const role = parseRole(data.role);
      if (!role) return NextResponse.json({ detail: 'Vai trò không hợp lệ' }, { status: 400 });
      updateData.role = role;
    }
    if (data.is_active !== undefined && data.is_active !== null) {
      if (typeof data.is_active !== 'boolean') return NextResponse.json({ detail: 'is_active phải là true/false' }, { status: 400 });
      updateData.is_active = data.is_active;
    }
    if (data.permissions !== undefined && data.permissions !== null) {
      const perms = parsePermissions(data.permissions);
      if (!perms) return NextResponse.json({ detail: 'Danh sách quyền không hợp lệ' }, { status: 400 });
      updateData.permissions = perms;
    }
    if (data.password) {
      if (typeof data.password !== 'string' || data.password.length < 6) {
        return NextResponse.json({ detail: 'Mật khẩu tối thiểu 6 ký tự' }, { status: 400 });
      }
      updateData.password_hash = await bcrypt.hash(data.password, 10);
    }

    // Không cho Admin tự hạ quyền hoặc tự khóa chính mình (tránh mất quyền quản trị)
    if (auth.user.id === userId && (updateData.role === 'User' || updateData.is_active === false)) {
      return NextResponse.json({ detail: 'Không thể tự hạ quyền hoặc tự khóa tài khoản đang đăng nhập' }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: USER_SELECT,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating user:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const auth = await requireAdmin(request);
    if (auth.error) return auth.error;

    const userId = parseId(params.id);
    if (!userId) return NextResponse.json({ detail: 'Invalid id' }, { status: 400 });

    // Ngăn Admin xóa chính mình
    if (auth.user.id === userId) {
      return NextResponse.json({ detail: 'Cannot delete yourself' }, { status: 400 });
    }

    const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!target) return NextResponse.json({ detail: 'User not found' }, { status: 404 });

    await prisma.user.delete({ where: { id: userId } });
    return NextResponse.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
