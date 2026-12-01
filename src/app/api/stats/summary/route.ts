import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request, 'dashboard');
    if (auth.error) return auth.error;

    const [total_materials, sumResult, groups, manufacturers] = await Promise.all([
      prisma.material.count({ where: { is_deleted: false } }),
      prisma.material.aggregate({ where: { is_deleted: false }, _sum: { so_luong: true } }),
      prisma.material.findMany({
        where: { is_deleted: false, nhom_vat_tu: { not: null, notIn: [''] } },
        select: { nhom_vat_tu: true },
        distinct: ['nhom_vat_tu'],
      }),
      prisma.material.findMany({
        where: { is_deleted: false, hang_san_xuat: { not: null, notIn: [''] } },
        select: { hang_san_xuat: true },
        distinct: ['hang_san_xuat'],
      }),
    ]);

    return NextResponse.json({
      total_materials,
      total_quantity: sumResult._sum.so_luong || 0,
      total_groups: groups.length,
      total_manufacturers: manufacturers.length,
    });
  } catch (error) {
    console.error('Error fetching stats summary:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
