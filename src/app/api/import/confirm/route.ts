import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';
import { storage } from '@/lib/supabase';
import { parseMapping, parseSheet, ImportError, IMPORT_MODES, type ImportMode } from '@/lib/importRows';
import { uploadPath, downloadUpload, applyImport } from '@/lib/importService';
import { isUniqueViolation } from '@/lib/materialFields';

export async function POST(request: Request) {
  let filename = '';
  let sheetName = '';
  let mode: ImportMode = 'append';
  let username = '';
  try {
    const auth = await requireUser(request, 'import');
    if (auth.error) return auth.error;
    const { user } = auth;
    username = user.username;

    const formData = await request.formData();
    filename = formData.get('filename') as string;
    const path = uploadPath(formData.get('file_id') as string, filename);
    sheetName = formData.get('sheet_name') as string;
    const mapping = parseMapping(formData.get('mapping') as string);
    const modeRaw = (formData.get('import_mode') as string) || 'append';
    if (!(IMPORT_MODES as string[]).includes(modeRaw)) {
      return NextResponse.json({ detail: 'Chế độ nhập không hợp lệ' }, { status: 400 });
    }
    mode = modeRaw as ImportMode;

    // Kiểm tra lại bằng đúng quy tắc của bước validate: chỉ nhập dòng hợp lệ
    const parsed = parseSheet(await downloadUpload(path), sheetName, mapping);
    if (parsed.valid.length === 0) {
      return NextResponse.json({ detail: 'Không có dòng hợp lệ để nhập' }, { status: 400 });
    }
    if (mode === 'replace' && parsed.invalid.length > 0) {
      // Thay thế toàn bộ khi file còn lỗi dễ làm mất vật tư ngoài ý muốn
      return NextResponse.json({
        detail: `File còn ${parsed.invalid.length} dòng lỗi. Hãy sửa file trước khi dùng chế độ "Đồng bộ toàn bộ theo file".`,
      }, { status: 400 });
    }

    const result = await applyImport({
      valid: parsed.valid,
      mappedFields: parsed.mappedFields,
      mode,
      username: user.username,
      source: `${filename} - ${sheetName}`,
    });

    const log = `Mode=${mode}; thêm ${result.inserted}, cập nhật ${result.updated}, khôi phục ${result.restored}, ` +
      `bỏ qua ${result.skipped}, xóa mềm ${result.deleted}; dòng lỗi bị bỏ ${parsed.invalid.length}.`;
    await prisma.importHistory.create({
      data: { file_name: filename, sheet_name: sheetName, imported_by: user.username, status: 'Success', log },
    });
    await prisma.auditLog.create({
      data: { user_id: user.id, action: 'IMPORT', table_name: 'materials', new_values: JSON.stringify({ filename, sheetName, mode, ...result }) },
    });

    await storage().remove([path]);

    return NextResponse.json({
      message: 'Nhập dữ liệu thành công',
      imported_count: result.inserted + result.updated + result.restored,
      ...result,
      error_rows: parsed.invalid.length,
    });
  } catch (error) {
    // Transaction đã rollback: dữ liệu giữ nguyên như trước khi nhập
    const detail = error instanceof ImportError || error instanceof SyntaxError
      ? error.message
      : isUniqueViolation(error) ? 'Trùng mã vật tư' : 'Lỗi khi ghi dữ liệu, không có thay đổi nào được lưu';
    if (!(error instanceof ImportError)) console.error('Confirm import error:', error);
    try {
      if (filename) {
        await prisma.importHistory.create({
          data: { file_name: filename, sheet_name: sheetName, imported_by: username, status: 'Failed', log: `Mode=${mode}; ${detail}` },
        });
      }
    } catch { /* không chặn phản hồi lỗi */ }
    return NextResponse.json({ detail }, { status: error instanceof ImportError ? 400 : 500 });
  }
}
