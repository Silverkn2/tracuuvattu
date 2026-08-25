import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import path from 'path';

const prisma = new PrismaClient();

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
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

    const formData = await request.formData();
    const files = formData.getAll('files') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ detail: 'No files uploaded' }, { status: 400 });
    }

    const currentImages = material.hinh_anh ? material.hinh_anh.split(',') : [];

    for (const file of files) {
      if (currentImages.length >= 5) break;

      const ext = path.extname(file.name);
      const baseName = material.ma_vat_tu ? material.ma_vat_tu : `id-${material.id}`;
      
      let newFilename = '';
      let newUrl = '';
      let idx = 0;
      while (true) {
        const suffix = idx > 0 ? `-${idx}` : '';
        newFilename = `${baseName}${suffix}${ext}`;
        const { data } = supabase.storage.from('images').getPublicUrl(`images/${newFilename}`);
        newUrl = data.publicUrl;
        
        // We do a simple string check to prevent duplicate URLs in DB
        if (!currentImages.includes(newUrl)) break;
        idx++;
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      
      const { error } = await supabase.storage.from('images').upload(`images/${newFilename}`, buffer, {
        contentType: file.type,
        upsert: true
      });
      
      if (error) {
        console.error("Supabase upload error:", error);
      }

      currentImages.push(newUrl);
    }

    const updated = await prisma.material.update({
      where: { id: materialId },
      data: { hinh_anh: currentImages.join(',') }
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error uploading image:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
