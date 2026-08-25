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
    if (!verifyToken(token)) return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });

    const results = await prisma.material.groupBy({
      by: ['hang_san_xuat'],
      where: { is_deleted: false, hang_san_xuat: { not: null, notIn: [''] } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 5
    });

    const data = results.map(r => ({
      name: r.hang_san_xuat,
      value: r._count.id
    }));

    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching stats by manufacturer:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
