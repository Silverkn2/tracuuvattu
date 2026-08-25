import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import * as xlsx from 'xlsx';

const uuidv4 = () => crypto.randomUUID();

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }
    if (!verifyToken(authHeader.split(' ')[1])) {
      return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    if (!file) {
      return NextResponse.json({ detail: 'File not provided' }, { status: 400 });
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    
    // Save to Supabase Storage instead of local /tmp
    const fileId = uuidv4();
    const storagePath = `tmp_uploads/${fileId}_${file.name}`;
    
    const { error } = await supabase.storage.from('images').upload(storagePath, fileBuffer, {
      contentType: file.type,
      upsert: true
    });

    if (error) {
      throw error;
    }

    // Read headers using xlsx
    const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
    const sheets = workbook.SheetNames;
    const firstSheet = workbook.Sheets[sheets[0]];
    const jsonData: any[] = xlsx.utils.sheet_to_json(firstSheet, { defval: "" });
    
    let headers: string[] = [];
    if (jsonData.length > 0) {
      headers = Object.keys(jsonData[0]);
    }

    return NextResponse.json({
      file_id: fileId,
      filename: file.name,
      sheets,
      default_headers: headers,
      preview_data: jsonData.slice(0, 5) // Return first 5 rows for preview
    });
  } catch (error: any) {
    console.error('Preview error:', error);
    return NextResponse.json({ detail: `Không thể đọc file: ${error.message}` }, { status: 400 });
  }
}
