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
      by: ['nhom_vat_tu'],
      where: { is_deleted: false, nhom_vat_tu: { not: null, notIn: [''] } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10
    });

    const data = results.map(r => ({
      name: r.nhom_vat_tu,
      value: r._count.id
    }));

    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching stats by group:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
