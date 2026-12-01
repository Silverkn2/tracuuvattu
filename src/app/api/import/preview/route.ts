import { NextResponse } from 'next/server';
import * as xlsx from 'xlsx';
import { requireUser } from '@/lib/guard';
import { storage } from '@/lib/supabase';
import { uploadPath } from '@/lib/importService';

const MAX_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, 'import');
    if (auth.error) return auth.error;

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ detail: 'File not provided' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ detail: 'File quá lớn (tối đa 15MB)' }, { status: 400 });
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());

    // Đọc trước để báo lỗi sớm nếu không phải file Excel, rồi mới lưu tạm lên Storage
    const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
    const sheets = workbook.SheetNames;
    const firstSheet = workbook.Sheets[sheets[0]];
    const jsonData: Record<string, unknown>[] = xlsx.utils.sheet_to_json(firstSheet, { defval: '' });
    const headers = jsonData.length > 0 ? Object.keys(jsonData[0]) : [];

    const fileId = crypto.randomUUID();
    const filename = file.name.replace(/[\\/]/g, '_');
    const { error } = await storage().upload(uploadPath(fileId, filename), fileBuffer, {
      contentType: file.type || 'application/octet-stream',
      upsert: true,
    });
    if (error) throw error;

    return NextResponse.json({
      file_id: fileId,
      filename,
      sheets,
      default_headers: headers,
      preview_data: jsonData.slice(0, 5),
    });
  } catch (error) {
    console.error('Preview error:', error);
    const msg = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ detail: `Không thể đọc file: ${msg}` }, { status: 400 });
  }
}
