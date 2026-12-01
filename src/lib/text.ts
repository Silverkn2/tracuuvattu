/**
 * Chuẩn hóa chuỗi tiếng Việt để tìm kiếm: chữ thường, bỏ dấu, đ → d, gom khoảng trắng.
 * Dùng chung cho cả lúc ghi (ten_vat_tu_chuan_hoa, thong_so_chuan_hoa) và lúc tìm.
 */
export function normalizeText(text: string | null | undefined): string {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}
