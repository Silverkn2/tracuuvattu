import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/guard';
import { USER_SELECT, parseRole, parsePermissions } from '@/lib/userFields';

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.error) return auth.error;

    const users = await prisma.user.findMany({ select: USER_SELECT, orderBy: { created_at: 'desc' } });
    return NextResponse.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin(request);
    if (auth.error) return auth.error;

    const data = await request.json();
    const username = typeof data?.username === 'string' ? data.username.trim() : '';
    const password = typeof data?.password === 'string' ? data.password : '';
    if (!username || !password) {
      return NextResponse.json({ detail: 'Username and password are required' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ detail: 'Mật khẩu tối thiểu 6 ký tự' }, { status: 400 });
    }

    const role = parseRole(data.role ?? 'User');
    if (!role) return NextResponse.json({ detail: 'Vai trò không hợp lệ' }, { status: 400 });
    const permissions = role === 'Admin' ? null : parsePermissions(data.permissions ?? ['dashboard', 'search']);
    if (role === 'User' && !permissions) return NextResponse.json({ detail: 'Danh sách quyền không hợp lệ' }, { status: 400 });

    const existingUser = await prisma.user.findUnique({ where: { username } });
    if (existingUser) {
      return NextResponse.json({ detail: 'Username already exists' }, { status: 400 });
    }

    const newUser = await prisma.user.create({
      data: {
        username,
        password_hash: await bcrypt.hash(password, 10),
        role,
        // Admin không dùng danh sách quyền: để CSDL dùng giá trị mặc định
        permissions: permissions ?? undefined,
      },
      select: USER_SELECT,
    });

    return NextResponse.json(newUser, { status: 201 });
  } catch (error) {
    console.error('Error creating user:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
