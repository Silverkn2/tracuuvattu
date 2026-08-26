import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '@/lib/auth';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });

    const adminUser = await prisma.user.findUnique({ where: { username: decoded.sub } });
    if (!adminUser || adminUser.role !== 'Admin') {
      return NextResponse.json({ detail: 'Admin access required' }, { status: 403 });
    }

    const userId = parseInt(params.id);
    const userToUpdate = await prisma.user.findUnique({ where: { id: userId } });
    
    if (!userToUpdate) {
      return NextResponse.json({ detail: 'User not found' }, { status: 404 });
    }

    const data = await request.json();
    const updateData: any = {};

    if (data.role !== undefined) updateData.role = data.role;
    if (data.is_active !== undefined) updateData.is_active = data.is_active;
    if (data.permissions !== undefined) updateData.permissions = data.permissions;
    if (data.password) {
      updateData.password_hash = await bcrypt.hash(data.password, 10);
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        username: true,
        role: true,
        is_active: true,
        permissions: true,
        created_at: true
      }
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
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });

    const adminUser = await prisma.user.findUnique({ where: { username: decoded.sub } });
    if (!adminUser || adminUser.role !== 'Admin') {
      return NextResponse.json({ detail: 'Admin access required' }, { status: 403 });
    }

    const userId = parseInt(params.id);
    
    // Ngăn Admin xóa chính mình
    if (adminUser.id === userId) {
      return NextResponse.json({ detail: 'Cannot delete yourself' }, { status: 400 });
    }

    await prisma.user.delete({
      where: { id: userId }
    });

    return NextResponse.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
