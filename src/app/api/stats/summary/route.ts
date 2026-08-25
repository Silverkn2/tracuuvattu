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

    const total_materials = await prisma.material.count({
      where: { is_deleted: false }
    });

    const sumResult = await prisma.material.aggregate({
      where: { is_deleted: false },
      _sum: { so_luong: true }
    });
    const total_quantity = sumResult._sum.so_luong || 0;

    const groups = await prisma.material.findMany({
      where: { is_deleted: false, nhom_vat_tu: { not: null, notIn: [''] } },
      select: { nhom_vat_tu: true },
      distinct: ['nhom_vat_tu']
    });
    const total_groups = groups.length;

    const manufacturers = await prisma.material.findMany({
      where: { is_deleted: false, hang_san_xuat: { not: null, notIn: [''] } },
      select: { hang_san_xuat: true },
      distinct: ['hang_san_xuat']
    });
    const total_manufacturers = manufacturers.length;

    return NextResponse.json({
      total_materials,
      total_quantity,
      total_groups,
      total_manufacturers
    });
  } catch (error) {
    console.error('Error fetching stats summary:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
