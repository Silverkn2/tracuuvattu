import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '@/lib/auth';

const prisma = new PrismaClient();

function normalizeText(text: string | null) {
  if (!text) return "";
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });

    const materialId = parseInt(params.id);
    const material = await prisma.material.findUnique({
      where: { id: materialId, is_deleted: false }
    });

    if (!material) {
      return NextResponse.json({ detail: 'Material not found' }, { status: 404 });
    }

    return NextResponse.json(material);
  } catch (error) {
    console.error('Error fetching material:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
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

    const materialId = parseInt(params.id);
    const material = await prisma.material.findUnique({
      where: { id: materialId, is_deleted: false }
    });
    if (!material) {
      return NextResponse.json({ detail: 'Material not found' }, { status: 404 });
    }

    const data = await request.json();
    data.ten_vat_tu_chuan_hoa = normalizeText(data.ten_vat_tu || "");
    data.thong_so_chuan_hoa = normalizeText(data.thong_so || "");
    data.nguoi_cap_nhat = user.username;

    const oldValues = JSON.stringify(material);

    const updated = await prisma.material.update({
      where: { id: materialId },
      data
    });

    await prisma.auditLog.create({
      data: {
        user_id: user.id,
        action: "UPDATE",
        table_name: "materials",
        record_id: material.id,
        old_values: oldValues,
        new_values: JSON.stringify(data)
      }
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating material:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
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

    const materialId = parseInt(params.id);
    const material = await prisma.material.findUnique({
      where: { id: materialId, is_deleted: false }
    });
    if (!material) {
      return NextResponse.json({ detail: 'Material not found' }, { status: 404 });
    }

    await prisma.material.update({
      where: { id: materialId },
      data: { is_deleted: true, nguoi_cap_nhat: user.username }
    });

    await prisma.auditLog.create({
      data: {
        user_id: user.id,
        action: "SOFT_DELETE",
        table_name: "materials",
        record_id: materialId
      }
    });

    return NextResponse.json({ message: 'Material soft deleted successfully' });
  } catch (error) {
    console.error('Error deleting material:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
