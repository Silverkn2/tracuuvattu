import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { normalizeText } from '@/lib/text';
import { parseNumber } from '@/lib/number';

/** Tìm vật tư theo mã (không phân biệt hoa/thường), kể cả bản ghi đã xóa mềm. */
export async function findByCode(code: string, excludeId?: number) {
  return prisma.material.findFirst({
    where: {
      ma_vat_tu: { equals: code.trim(), mode: 'insensitive' },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
  });
}

/** Lỗi vi phạm ràng buộc unique của Postgres/Prisma (P2002). */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Các trường nghiệp vụ client được phép ghi khi thêm/sửa vật tư (B3). */
const TEXT_FIELDS = [
  'ma_vat_tu', 'ten_vat_tu', 'thong_so', 'don_vi_tinh',
  'hang_san_xuat', 'model', 'xuat_xu', 'nha_cung_cap', 'nhom_vat_tu', 'loai_vat_tu', 'thiet_bi_su_dung',
  'vi_tri_kho', 'day', 'ke', 'tang', 'o',
  'so_lo', 'so_serial', 'tinh_trang', 'ghi_chu', 'tai_lieu',
] as const;
const NUMBER_FIELDS = ['so_luong', 'don_gia', 'thanh_tien'] as const;
const NUMBER_LABELS: Record<(typeof NUMBER_FIELDS)[number], string> = {
  so_luong: 'Số lượng', don_gia: 'Đơn giá', thanh_tien: 'Thành tiền',
};

/** Dữ liệu vật tư gửi lên không hợp lệ (route trả 400). */
export class MaterialInputError extends Error {}
const DATE_FIELDS = ['ngay_nhap_kho', 'han_bao_hanh'] as const;

/**
 * Chỉ giữ lại các trường cho phép và ép đúng kiểu.
 * Bỏ qua mọi trường hệ thống (id, is_deleted, nguoi_tao, hinh_anh, *_chuan_hoa...).
 */
export function pickMaterialInput(body: unknown): Record<string, string | number | Date | null> {
  const src = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const out: Record<string, string | number | Date | null> = {};

  for (const f of TEXT_FIELDS) {
    if (!(f in src)) continue;
    const v = src[f];
    out[f] = v === null || v === undefined || v === '' ? null : String(v).trim();
  }
  for (const f of NUMBER_FIELDS) {
    if (!(f in src)) continue;
    const v = src[f];
    // D3: đọc được "1.234,5"; giá trị sai định dạng bị từ chối (400) thay vì bỏ qua âm thầm
    const n = parseNumber(typeof v === 'number' ? v : String(v));
    if ('error' in n) throw new MaterialInputError(`${NUMBER_LABELS[f]}: ${n.error}`);
    out[f] = n.value;
  }
  for (const f of DATE_FIELDS) {
    if (!(f in src)) continue;
    const v = src[f];
    if (v === null || v === undefined || v === '') { out[f] = null; continue; }
    const d = new Date(String(v));
    if (!Number.isNaN(d.getTime())) out[f] = d;
  }
  return out;
}

/** Tính lại các cột chuẩn hóa từ giá trị cuối cùng (sau khi gộp với bản ghi cũ nếu có). */
export function withNormalized(
  data: Record<string, unknown>,
  existing?: { ten_vat_tu: string | null; thong_so: string | null },
) {
  const ten = 'ten_vat_tu' in data ? (data.ten_vat_tu as string | null) : existing?.ten_vat_tu ?? null;
  const ts = 'thong_so' in data ? (data.thong_so as string | null) : existing?.thong_so ?? null;
  return { ...data, ten_vat_tu_chuan_hoa: normalizeText(ten), thong_so_chuan_hoa: normalizeText(ts) };
}
