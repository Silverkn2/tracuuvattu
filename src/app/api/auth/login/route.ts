import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { comparePassword, createToken } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const username = formData.get('username') as string;
    const password = formData.get('password') as string;

    if (!username || !password) {
      return NextResponse.json({ detail: 'Incorrect email or password' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { username },
    });

    if (!user || !(await comparePassword(password, user.password_hash))) {
      return NextResponse.json({ detail: 'Incorrect email or password' }, { status: 400 });
    }

    if (!user.is_active) {
      return NextResponse.json({ detail: 'Inactive user' }, { status: 400 });
    }

    // Default expiration is 1 day
    const token = createToken({ sub: user.username });

    return NextResponse.json({
      access_token: token,
      token_type: 'bearer',
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ detail: 'Internal Server Error' }, { status: 500 });
  }
}
