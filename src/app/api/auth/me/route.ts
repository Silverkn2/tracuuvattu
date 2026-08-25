import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);

    if (!decoded || !decoded.sub) {
      return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { username: decoded.sub },
    });

    if (!user) {
      return NextResponse.json({ detail: 'User not found' }, { status: 401 });
    }

    if (!user.is_active) {
      return NextResponse.json({ detail: 'Inactive user' }, { status: 400 });
    }

    // Exclude password_hash
    const { password_hash, ...userWithoutPassword } = user;
    return NextResponse.json(userWithoutPassword);
  } catch (error) {
    console.error('Me endpoint error:', error);
    return NextResponse.json({ detail: 'Internal Server Error' }, { status: 500 });
  }
}
