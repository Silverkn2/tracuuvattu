import * as xlsx from 'xlsx';
import { normalizeText } from '@/lib/text';

/** Các trường hệ thống có thể ánh xạ từ Excel. */
export const IMPORT_TEXT_FIELDS = [
  'ma_vat_tu', 'ten_vat_tu', 'thong_so', 'don_vi_tinh', 'hang_san_xuat', 'model', 'xuat_xu',
  'nha_cung_cap', 'nhom_vat_tu', 'loai_vat_tu', 'thiet_bi_su_dung', 'vi_tri_kho', 'tinh_trang', 'ghi_chu',
] as const;
export const IMPORT_NUMBER_FIELDS = ['so_luong', 'don_gia', 'thanh_tien'] as const;
export const IMPORT_FIELDS = [...IMPORT_TEXT_FIELDS, ...IMPORT_NUMBER_FIELDS] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export type ImportMode = 'append' | 'upsert' | 'replace';
export const IMPORT_MODES: ImportMode[] = ['append', 'upsert', 'replace'];

export type ParsedRow = {
  row_index: number; // số dòng trong Excel (dòng tiêu đề = 1)
  data: Partial<Record<ImportField, string | number | null>>;
  errors: string[];
};

export type ParseResult = {
  mappedFields: ImportField[];
  rows: ParsedRow[];
  valid: ParsedRow[];
  invalid: ParsedRow[];
};

/** Mã vật tư dùng để so trùng (không phân biệt hoa/thường, bỏ khoảng trắng đầu/cuối). */
export const codeKey = (code: string) => code.trim().toUpperCase();

function toNumber(v: unknown): number | null | 'NaN' {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 'NaN';
  const n = Number(String(v).trim());
  return Number.isFinite(n) ? n : 'NaN';
}

/** Đọc mapping {trường hệ thống: tên cột Excel}, bỏ trường lạ. */
export function parseMapping(raw: string | null): Partial<Record<ImportField, string>> {
  const obj = raw ? JSON.parse(raw) : {};
  const out: Partial<Record<ImportField, string>> = {};
  for (const f of IMPORT_FIELDS) {
    if (typeof obj?.[f] === 'string' && obj[f].trim() !== '') out[f] = obj[f];
  }
  return out;
}

/**
 * Đọc sheet, ánh xạ cột và kiểm tra từng dòng.
 * Quy tắc (D1): mã vật tư bắt buộc, không trùng trong file; tên bắt buộc; số lượng là số >= 0.
 */
export function parseSheet(buffer: Buffer, sheetName: string, mapping: Partial<Record<ImportField, string>>): ParseResult {
  if (!mapping.ma_vat_tu) throw new ImportError('Bắt buộc ánh xạ cột "Mã vật tư".');
  if (!mapping.ten_vat_tu) throw new ImportError('Bắt buộc ánh xạ cột "Tên vật tư".');

  const workbook = xlsx.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new ImportError('Sheet không tồn tại');
  const table: Record<string, unknown>[] = xlsx.utils.sheet_to_json(sheet, { defval: null });

  const mappedFields = Object.keys(mapping) as ImportField[];
  const rows: ParsedRow[] = table.map((src, idx) => {
    const data: ParsedRow['data'] = {};
    const errors: string[] = [];

    for (const f of mappedFields) {
      const col = mapping[f]!;
      const v = col in src ? src[col] : null;
      if ((IMPORT_NUMBER_FIELDS as readonly string[]).includes(f)) {
        const n = toNumber(v);
        if (n === 'NaN') { errors.push(`${f === 'so_luong' ? 'Số lượng' : f} không phải kiểu số`); data[f] = null; }
        else data[f] = n;
      } else {
        const s = v === null || v === undefined ? '' : String(v).trim();
        data[f] = s === '' ? null : s;
      }
    }

    if (!data.ma_vat_tu) errors.push('Mã vật tư bị trống');
    if (!data.ten_vat_tu) errors.push('Tên vật tư bị trống');
    if (typeof data.so_luong === 'number' && data.so_luong < 0) errors.push('Số lượng âm');

    return { row_index: idx + 2, data, errors };
  });

  // Trùng mã trong cùng file: báo lỗi tất cả các dòng trùng (không tự chọn dòng nào đúng)
  const byCode = new Map<string, ParsedRow[]>();
  for (const r of rows) {
    if (!r.data.ma_vat_tu) continue;
    const k = codeKey(String(r.data.ma_vat_tu));
    (byCode.get(k) ?? byCode.set(k, []).get(k)!).push(r);
  }
  for (const group of byCode.values()) {
    if (group.length < 2) continue;
    const lines = group.map((r) => r.row_index).join(', ');
    for (const r of group) r.errors.push(`Mã vật tư trùng trong file (dòng ${lines})`);
  }

  return {
    mappedFields,
    rows,
    valid: rows.filter((r) => r.errors.length === 0),
    invalid: rows.filter((r) => r.errors.length > 0),
  };
}

/**
 * Cột chuẩn hóa tính từ dữ liệu dòng. Trả null khi ô nguồn trống để lúc cập nhật
 * (COALESCE) giữ nguyên giá trị cũ thay vì ghi đè bằng chuỗi rỗng.
 */
export function normalizedOf(data: ParsedRow['data']) {
  return {
    ten_vat_tu_chuan_hoa: data.ten_vat_tu ? normalizeText(data.ten_vat_tu as string) : null,
    thong_so_chuan_hoa: data.thong_so ? normalizeText(data.thong_so as string) : null,
  };
}

export class ImportError extends Error {}
