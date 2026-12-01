import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request, 'dashboard');
    if (auth.error) return auth.error;

    const results = await prisma.material.groupBy({
      by: ['hang_san_xuat'],
      where: { is_deleted: false, hang_san_xuat: { not: null, notIn: [''] } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 5,
    });

    return NextResponse.json(results.map((r) => ({ name: r.hang_san_xuat, value: r._count.id })));
  } catch (error) {
    console.error('Error fetching stats by manufacturer:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
