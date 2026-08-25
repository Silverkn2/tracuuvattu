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
    if (!decoded) return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });

    const nhom_vat_tu_raw = await prisma.material.findMany({
      where: { is_deleted: false, nhom_vat_tu: { not: null } },
      select: { nhom_vat_tu: true },
      distinct: ['nhom_vat_tu']
    });
    
    const hang_san_xuat_raw = await prisma.material.findMany({
      where: { is_deleted: false, hang_san_xuat: { not: null } },
      select: { hang_san_xuat: true },
      distinct: ['hang_san_xuat']
    });

    const nhom_vat_tu = nhom_vat_tu_raw.map(n => n.nhom_vat_tu).filter(Boolean).sort();
    const hang_san_xuat = hang_san_xuat_raw.map(h => h.hang_san_xuat).filter(Boolean).sort();

    return NextResponse.json({
      nhom_vat_tu,
      hang_san_xuat
    });
  } catch (error) {
    console.error('Error fetching filters:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
