import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '@/lib/auth';

const prisma = new PrismaClient();

// Helper to normalize text
function normalizeText(text: string | null) {
  if (!text) return "";
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Compute simple score for search
function computeSearchScore(material: any, q: string, normalizedQ: string) {
  let score = 0;
  if (material.ma_vat_tu && material.ma_vat_tu.includes(q)) score += 100;
  if (material.ten_vat_tu_chuan_hoa && material.ten_vat_tu_chuan_hoa.includes(normalizedQ)) score += 50;
  if (material.model && material.model.includes(q)) score += 30;
  if (material.hang_san_xuat && material.hang_san_xuat.includes(q)) score += 20;
  if (material.thong_so_chuan_hoa && material.thong_so_chuan_hoa.includes(normalizedQ)) score += 10;
  return score;
}

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });

    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page') || '1');
    const size = parseInt(url.searchParams.get('size') || '20');
    const q = url.searchParams.get('q');
    const nhom_vat_tu = url.searchParams.get('nhom_vat_tu');
    const hang_san_xuat = url.searchParams.get('hang_san_xuat');
    const advanced_filters = url.searchParams.get('advanced_filters');

    const where: any = { is_deleted: false };

    if (q) {
      const normalizedQ = normalizeText(q);
      where.OR = [
        { ma_vat_tu: { contains: q } },
        { ten_vat_tu_chuan_hoa: { contains: normalizedQ } },
        { thong_so_chuan_hoa: { contains: normalizedQ } },
        { model: { contains: q } },
        { hang_san_xuat: { contains: q } }
      ];
    }
    
    if (nhom_vat_tu) {
      where.nhom_vat_tu = nhom_vat_tu;
    }
    
    if (hang_san_xuat) {
      where.hang_san_xuat = hang_san_xuat;
    }

    if (advanced_filters) {
      try {
        const filters = JSON.parse(advanced_filters);
        for (const f of filters) {
          const { column, operator, value } = f;
          if (!column || !operator || value === undefined || value === "") continue;
          
          if (operator === 'contains') where[column] = { contains: value };
          else if (operator === 'equals') where[column] = value;
          else if (operator === 'starts_with') where[column] = { startsWith: value };
          else if (operator === '>') where[column] = { gt: parseFloat(value) };
          else if (operator === '<') where[column] = { lt: parseFloat(value) };
          else if (operator === '>=') where[column] = { gte: parseFloat(value) };
          else if (operator === '<=') where[column] = { lte: parseFloat(value) };
          else if (operator === '!=') where[column] = { not: value };
        }
      } catch (e) {}
    }

    const total = await prisma.material.count({ where });
    let materials = await prisma.material.findMany({
      where,
      skip: (page - 1) * size,
      take: size,
      orderBy: q ? undefined : { ten_vat_tu_chuan_hoa: 'asc' }
    });

    if (q) {
      const normalizedQ = normalizeText(q);
      materials.sort((a, b) => computeSearchScore(b, q, normalizedQ) - computeSearchScore(a, q, normalizedQ));
    }

    return NextResponse.json({
      items: materials,
      total,
      page,
      size
    });
  } catch (error) {
    console.error('Error fetching materials:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });

    const user = await prisma.user.findUnique({ where: { username: decoded.sub } });
    
    if (!user) {
      return NextResponse.json({ detail: 'User not found' }, { status: 401 });
    }

    let hasAccess = user.role === 'Admin';
    if (!hasAccess && user.role === 'User' && user.permissions) {
      try {
        const perms = Array.isArray(user.permissions) ? user.permissions : JSON.parse(user.permissions as string);
        if (perms.includes('materials')) hasAccess = true;
      } catch (e) {}
    }

    if (!hasAccess) {
      return NextResponse.json({ detail: 'Access denied: requires materials permission' }, { status: 403 });
    }

    const data = await request.json();
    data.ten_vat_tu_chuan_hoa = normalizeText(data.ten_vat_tu || "");
    data.thong_so_chuan_hoa = normalizeText(data.thong_so || "");
    data.nguoi_tao = user.username;

    const material = await prisma.material.create({
      data
    });

    await prisma.auditLog.create({
      data: {
        user_id: user.id,
        action: "CREATE",
        table_name: "materials",
        record_id: material.id,
        new_values: JSON.stringify(data)
      }
    });

    return NextResponse.json(material);
  } catch (error) {
    console.error('Error creating material:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
