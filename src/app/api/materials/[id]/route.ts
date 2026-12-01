import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';
import { pickMaterialInput, withNormalized } from '@/lib/materialFields';

function parseId(raw: string): number | null {
  const id = parseInt(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const auth = await requireUser(request);
    if (auth.error) return auth.error;

    const materialId = parseId(params.id);
    if (!materialId) return NextResponse.json({ detail: 'Invalid id' }, { status: 400 });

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
    const auth = await requireUser(request, 'materials');
    if (auth.error) return auth.error;
    const { user } = auth;

    const materialId = parseId(params.id);
    if (!materialId) return NextResponse.json({ detail: 'Invalid id' }, { status: 400 });

    const material = await prisma.material.findUnique({
      where: { id: materialId, is_deleted: false }
    });
    if (!material) {
      return NextResponse.json({ detail: 'Material not found' }, { status: 404 });
    }

    // B3: chỉ nhận các trường nghiệp vụ; cột chuẩn hóa tính từ giá trị cuối cùng
    const input = pickMaterialInput(await request.json());
    const data = {
      ...withNormalized(input, material),
      nguoi_cap_nhat: user.username,
    } as Prisma.MaterialUpdateInput;

    const updated = await prisma.material.update({
      where: { id: materialId },
      data
    });

    await prisma.auditLog.create({
      data: {
        user_id: user.id,
        action: 'UPDATE',
        table_name: 'materials',
        record_id: material.id,
        old_values: JSON.stringify(material),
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
    const auth = await requireUser(request, 'materials');
    if (auth.error) return auth.error;
    const { user } = auth;

    const materialId = parseId(params.id);
    if (!materialId) return NextResponse.json({ detail: 'Invalid id' }, { status: 400 });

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
        action: 'SOFT_DELETE',
        table_name: 'materials',
        record_id: materialId,
        old_values: JSON.stringify(material)
      }
    });

    return NextResponse.json({ message: 'Material soft deleted successfully' });
  } catch (error) {
    console.error('Error deleting material:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
