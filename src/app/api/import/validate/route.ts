import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';
import { PrismaClient } from '@prisma/client';
import { supabase } from '@/lib/supabase';
import * as xlsx from 'xlsx';

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 });
    }
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ detail: 'Invalid token' }, { status: 401 });
    }

    const prisma = new PrismaClient();
    const user = await prisma.user.findUnique({ where: { username: decoded.sub } });
    
    if (!user) {
      return NextResponse.json({ detail: 'User not found' }, { status: 401 });
    }

    let hasAccess = user.role === 'Admin';
    if (!hasAccess && user.role === 'User' && user.permissions) {
      try {
        const perms = Array.isArray(user.permissions) ? user.permissions : JSON.parse(user.permissions as string);
        if (perms.includes('import')) hasAccess = true;
      } catch (e) {}
    }

    if (!hasAccess) {
      return NextResponse.json({ detail: 'Access denied: requires import permission' }, { status: 403 });
    }

    const formData = await request.formData();
    const fileId = formData.get('file_id') as string;
    const filename = formData.get('filename') as string;
    const sheetName = formData.get('sheet_name') as string;
    const mapping = formData.get('mapping') as string;

    const storagePath = `tmp_uploads/${fileId}_${filename}`;
    
    let fileBuffer: Buffer;
    const { data, error } = await supabase.storage.from('images').download(storagePath);
    if (error || !data) {
      return NextResponse.json({ detail: 'Không tìm thấy file đã tải lên' }, { status: 404 });
    }
    fileBuffer = Buffer.from(await data.arrayBuffer());

    const mappingDict = JSON.parse(mapping);
    const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      return NextResponse.json({ detail: 'Sheet không tồn tại' }, { status: 400 });
    }

    const df: any[] = xlsx.utils.sheet_to_json(sheet, { defval: null });
    
    let errors = [];
    let validRows = [];
    
    for (let idx = 0; idx < df.length; idx++) {
      const row = df[idx];
      let rowData: any = {};
      let rowErrors: string[] = [];
      
      // Map columns
      for (const [dbField, excelCol] of Object.entries(mappingDict)) {
        if (excelCol && (excelCol as string) in row) {
          let val = row[excelCol as string];
          if (val === "" || val === undefined) val = null;
          rowData[dbField] = val;
        }
      }
      
      // Validations
      if (!rowData.ten_vat_tu) {
        rowErrors.push("Tên vật tư bị trống");
      }
      
      if (rowData.so_luong !== null && rowData.so_luong !== undefined) {
        let parsed = parseFloat(rowData.so_luong);
        if (isNaN(parsed)) {
          rowErrors.push("Số lượng không phải kiểu số");
          rowData.so_luong = 0;
        } else if (parsed < 0) {
          rowErrors.push("Số lượng âm");
          rowData.so_luong = parsed;
        } else {
          rowData.so_luong = parsed;
        }
      } else {
         rowData.so_luong = 0;
      }
      
      const rowDict = {
        row_index: idx + 2,
        data: rowData,
        errors: rowErrors
      };
      
      if (rowErrors.length > 0) {
        errors.push(rowDict);
      } else {
        validRows.push(rowDict);
      }
    }
    
    return NextResponse.json({
      total_rows: df.length,
      valid_count: validRows.length,
      error_count: errors.length,
      errors: errors.slice(0, 50),
      valid_preview: validRows.slice(0, 10)
    });

  } catch (error: any) {
    console.error('Validate error:', error);
    return NextResponse.json({ detail: `Lỗi khi xử lý dữ liệu: ${error.message}` }, { status: 400 });
  }
}
