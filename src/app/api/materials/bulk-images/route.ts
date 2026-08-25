import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import path from 'path';

const prisma = new PrismaClient();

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
    if (!user || user.role !== 'Admin') {
      return NextResponse.json({ detail: 'Admin access required' }, { status: 403 });
    }

    const formData = await request.formData();
    const files = formData.getAll('files') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ detail: 'No files uploaded' }, { status: 400 });
    }

    let successCount = 0;
    let errors: string[] = [];

    for (const file of files) {
      const ext = path.extname(file.name);
      const baseName = path.basename(file.name, ext);
      
      const material = await prisma.material.findFirst({
        where: { ma_vat_tu: baseName, is_deleted: false }
      });

      if (!material) {
        errors.push(file.name);
        continue;
      }

      const currentImages = material.hinh_anh ? material.hinh_anh.split(',') : [];
      if (currentImages.length >= 5) {
        errors.push(`${file.name} (Đã đạt tối đa 5 ảnh)`);
        continue;
      }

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
      
      if (!error) {
        currentImages.push(newUrl);
        await prisma.material.update({
          where: { id: material.id },
          data: { hinh_anh: currentImages.join(',') }
        });
        successCount++;
      } else {
        errors.push(file.name);
      }
    }

    return NextResponse.json({ success_count: successCount, errors });
  } catch (error) {
    console.error('Error in bulk image upload:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
