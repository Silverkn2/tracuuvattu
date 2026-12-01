import { NextResponse } from 'next/server';
import { requireUser, publicUser } from '@/lib/guard';

export async function GET(request: Request) {
  try {
    // Tài khoản bị khóa/xóa → 401 → client tự đăng xuất
    const auth = await requireUser(request);
    if (auth.error) return auth.error;
    return NextResponse.json(publicUser(auth.user));
  } catch (error) {
    console.error('Me endpoint error:', error);
    return NextResponse.json({ detail: 'Internal Server Error' }, { status: 500 });
  }
}
