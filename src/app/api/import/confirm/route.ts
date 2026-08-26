import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { verifyToken } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import * as xlsx from 'xlsx';

const prisma = new PrismaClient();

function normalizeText(text: string | null) {
  if (!text) return "";
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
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
    const importMode = formData.get('import_mode') as string || 'append';

    const storagePath = `tmp_uploads/${fileId}_${filename}`;
    
    let fileBuffer: Buffer;
    const { data, error } = await supabase.storage.from('images').download(storagePath);
    if (error || !data) {
      return NextResponse.json({ detail: 'File not found' }, { status: 404 });
    }
    fileBuffer = Buffer.from(await data.arrayBuffer());

    const mappingDict = JSON.parse(mapping);
    const workbook = xlsx.read(fileBuffer, { type: 'buffer' });
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      return NextResponse.json({ detail: 'Sheet không tồn tại' }, { status: 400 });
    }

    const df: any[] = xlsx.utils.sheet_to_json(sheet, { defval: null });
    
    // Begin transaction-like operations
    if (importMode === 'replace') {
      await prisma.material.deleteMany({});
    }

    let importedCount = 0;
    
    // Batch inserts for better performance
    const materialsToCreate = [];

    for (const row of df) {
      let rowData: any = {};
      for (const [dbField, excelCol] of Object.entries(mappingDict)) {
        if (excelCol && (excelCol as string) in row) {
          let val = row[excelCol as string];
          if (val !== "" && val !== null && val !== undefined) {
             if (dbField === 'so_luong' || dbField === 'don_gia' || dbField === 'thanh_tien') {
                rowData[dbField] = parseFloat(val) || 0;
             } else {
                rowData[dbField] = String(val);
             }
          }
        }
      }
      
      if (!rowData.ten_vat_tu) continue; // Skip invalid
      
      rowData.ten_vat_tu_chuan_hoa = normalizeText(rowData.ten_vat_tu);
      rowData.thong_so_chuan_hoa = normalizeText(rowData.thong_so || "");
      rowData.nguon_du_lieu = `${filename} - ${sheetName}`;
      rowData.nguoi_tao = user.username;
      
      materialsToCreate.push(rowData);
    }
    
    // Chunking to avoid sqlite limits
    const chunkSize = 100;
    for (let i = 0; i < materialsToCreate.length; i += chunkSize) {
      const chunk = materialsToCreate.slice(i, i + chunkSize);
      await prisma.material.createMany({ data: chunk });
      importedCount += chunk.length;
    }
    
    await prisma.importHistory.create({
      data: {
        file_name: filename,
        sheet_name: sheetName,
        imported_by: user.username,
        status: "Success",
        log: `Imported ${importedCount} records successfully (Mode: ${importMode}).`
      }
    });

    // Cleanup temp file
    await supabase.storage.from('images').remove([storagePath]);

    return NextResponse.json({ message: "Nhập dữ liệu thành công", imported_count: importedCount });
  } catch (error: any) {
    console.error('Confirm import error:', error);
    return NextResponse.json({ detail: `Lỗi khi import: ${error.message}` }, { status: 400 });
  }
}
