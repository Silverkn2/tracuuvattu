import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';
import { pickMaterialInput, withNormalized, findByCode, isUniqueViolation, MaterialInputError } from '@/lib/materialFields';

function parseId(raw: string): number | null {
  const id = parseInt(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const auth = await requireUser(request, ['search', 'materials', 'import']);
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

    // D1: nếu đổi mã thì mã mới phải có giá trị và chưa thuộc vật tư khác (kể cả đã xóa mềm)
    if ('ma_vat_tu' in input) {
      const code = typeof input.ma_vat_tu === 'string' ? input.ma_vat_tu : '';
      if (!code) return NextResponse.json({ detail: 'Mã vật tư là bắt buộc' }, { status: 400 });
      const other = await findByCode(code, materialId);
      if (other) {
        return NextResponse.json({
          detail: `Mã vật tư "${other.ma_vat_tu}" đã thuộc vật tư khác${other.is_deleted ? ' (đã xóa)' : ''}`,
          existing_id: other.id,
        }, { status: 409 });
      }
    }
    if ('ten_vat_tu' in input && !input.ten_vat_tu) {
      return NextResponse.json({ detail: 'Tên vật tư là bắt buộc' }, { status: 400 });
    }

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
    if (error instanceof MaterialInputError) {
      return NextResponse.json({ detail: error.message }, { status: 400 });
    }
    if (isUniqueViolation(error)) {
      return NextResponse.json({ detail: 'Mã vật tư đã tồn tại' }, { status: 409 });
    }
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
