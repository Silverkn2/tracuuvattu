import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';
import { supabase } from '@/lib/supabase';
import path from 'path';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    // B2: upload ảnh là thao tác sửa dữ liệu → bắt buộc quyền "materials"
    const auth = await requireUser(request, 'materials');
    if (auth.error) return auth.error;

    const materialId = parseInt(params.id);
    if (!Number.isInteger(materialId)) {
      return NextResponse.json({ detail: 'Invalid id' }, { status: 400 });
    }
    const material = await prisma.material.findUnique({
      where: { id: materialId, is_deleted: false }
    });

    if (!material) {
      return NextResponse.json({ detail: 'Material not found' }, { status: 404 });
    }

    const formData = await request.formData();
    const files = formData.getAll('files') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ detail: 'No files uploaded' }, { status: 400 });
    }

    const currentImages = material.hinh_anh ? material.hinh_anh.split(',') : [];
    const errors: string[] = [];

    for (const file of files) {
      if (currentImages.length >= 5) break;
      if (!file.type.startsWith('image/')) {
        errors.push(`${file.name} (không phải file ảnh)`);
        continue;
      }

      const ext = path.extname(file.name).toLowerCase();
      const baseName = material.ma_vat_tu ? material.ma_vat_tu : `id-${material.id}`;

      let newFilename = '';
      let newUrl = '';
      let idx = 0;
      while (true) {
        const suffix = idx > 0 ? `-${idx}` : '';
        newFilename = `${baseName}${suffix}${ext}`;
        const { data } = supabase.storage.from('images').getPublicUrl(`images/${newFilename}`);
        newUrl = data.publicUrl;
        if (!currentImages.includes(newUrl)) break;
        idx++;
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const { error } = await supabase.storage.from('images').upload(`images/${newFilename}`, buffer, {
        contentType: file.type,
        upsert: true
      });

      if (error) {
        // Chỉ lưu URL khi tải lên thành công
        console.error('Supabase upload error:', error);
        errors.push(file.name);
        continue;
      }
      currentImages.push(newUrl);
    }

    const updated = await prisma.material.update({
      where: { id: materialId },
      data: { hinh_anh: currentImages.join(','), nguoi_cap_nhat: auth.user.username }
    });

    return NextResponse.json({ ...updated, upload_errors: errors });
  } catch (error) {
    console.error('Error uploading image:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
