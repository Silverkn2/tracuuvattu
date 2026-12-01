import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request, 'dashboard');
    if (auth.error) return auth.error;

    const results = await prisma.material.groupBy({
      by: ['nhom_vat_tu'],
      where: { is_deleted: false, nhom_vat_tu: { not: null, notIn: [''] } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10,
    });

    return NextResponse.json(results.map((r) => ({ name: r.nhom_vat_tu, value: r._count.id })));
  } catch (error) {
    console.error('Error fetching stats by group:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
