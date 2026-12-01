import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request, ['search', 'materials', 'import']);
    if (auth.error) return auth.error;

    const [nhomRaw, hangRaw] = await Promise.all([
      prisma.material.findMany({
        where: { is_deleted: false, nhom_vat_tu: { not: null } },
        select: { nhom_vat_tu: true },
        distinct: ['nhom_vat_tu'],
      }),
      prisma.material.findMany({
        where: { is_deleted: false, hang_san_xuat: { not: null } },
        select: { hang_san_xuat: true },
        distinct: ['hang_san_xuat'],
      }),
    ]);

    const nhom_vat_tu = nhomRaw.map((n) => n.nhom_vat_tu).filter(Boolean).sort();
    const hang_san_xuat = hangRaw.map((h) => h.hang_san_xuat).filter(Boolean).sort();

    return NextResponse.json({ nhom_vat_tu, hang_san_xuat });
  } catch (error) {
    console.error('Error fetching filters:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
