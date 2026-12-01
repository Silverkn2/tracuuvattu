import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/guard';
import { parseMapping, parseSheet, ImportError, IMPORT_MODES, type ImportMode } from '@/lib/importRows';
import { uploadPath, downloadUpload, planImport, loadCodeStatus } from '@/lib/importService';

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, 'import');
    if (auth.error) return auth.error;

    const formData = await request.formData();
    const path = uploadPath(formData.get('file_id') as string, formData.get('filename') as string);
    const sheetName = formData.get('sheet_name') as string;
    const mapping = parseMapping(formData.get('mapping') as string);
    const modeRaw = (formData.get('import_mode') as string) || 'append';
    const mode: ImportMode = (IMPORT_MODES as string[]).includes(modeRaw) ? (modeRaw as ImportMode) : 'append';

    const parsed = parseSheet(await downloadUpload(path), sheetName, mapping);

    // Kế hoạch cho cả 3 chế độ (đọc CSDL một lần) để giao diện hiển thị trước khi người dùng chọn
    const status = await loadCodeStatus();
    const [append, upsert, replace] = await Promise.all(
      IMPORT_MODES.map((m) => planImport(parsed.valid, m, status)),
    );

    return NextResponse.json({
      total_rows: parsed.rows.length,
      valid_count: parsed.valid.length,
      error_count: parsed.invalid.length,
      errors: parsed.invalid.slice(0, 50).map(({ row_index, data, errors }) => ({ row_index, data, errors })),
      valid_preview: parsed.valid.slice(0, 10),
      plans: { append, upsert, replace },
      selected_mode: mode,
    });
  } catch (error) {
    if (error instanceof ImportError || error instanceof SyntaxError) {
      return NextResponse.json({ detail: error.message }, { status: 400 });
    }
    console.error('Validate error:', error);
    return NextResponse.json({ detail: 'Lỗi khi xử lý dữ liệu' }, { status: 500 });
  }
}
