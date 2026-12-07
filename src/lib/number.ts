/**
 * Đọc số nhập tay theo thói quen Việt Nam (D3).
 *
 * - "1.234,5" -> 1234.5 ; "1,234.5" -> 1234.5 (dấu xuất hiện sau cùng là dấu thập phân)
 * - "1.234.567" / "1,234,567" -> 1234567 (nhiều dấu giống nhau = phân cách nghìn)
 * - "12,5" -> 12.5 ; "12.5" -> 12.5 ; "0,500" -> 0.5
 * - Bỏ khoảng trắng (kể cả khoảng trắng không ngắt) và đơn vị tiền "đ", "₫", "VND"
 *   ("150.000 đ" -> 150000).
 * - "1.500" hoặc "1,500" (một dấu, đúng 3 chữ số phía sau, phần nguyên khác 0) không rõ là
 *   phần nghìn hay thập phân: trả lỗi thay vì đoán, để tránh lệch giá trị 1000 lần.
 */
export type ParsedNumber = { value: number | null } | { error: string };

const GROUPED = (sep: string) => new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`);

export function parseNumber(raw: unknown): ParsedNumber {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw === 'number') return Number.isFinite(raw) ? { value: raw } : { error: 'không phải kiểu số' };
  if (typeof raw !== 'string') return { error: 'không phải kiểu số' };

  let s = raw.replace(/[\s  ]/g, '');
  // Có đơn vị tiền đồng (không có phần lẻ) thì một dấu + 3 chữ số chắc chắn là phân cách nghìn
  const isMoney = /(₫|đ|vnđ|vnd)$/i.test(s);
  s = s.replace(/(₫|đ|vnđ|vnd)$/i, '');
  if (s === '') return raw.trim() === '' ? { value: null } : { error: 'không phải kiểu số' };

  let sign = '';
  if (s[0] === '-' || s[0] === '+') { sign = s[0] === '-' ? '-' : ''; s = s.slice(1); }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return { error: 'không phải kiểu số' };

  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let intPart: string;
  let fracPart = '';

  if (lastDot >= 0 && lastComma >= 0) {
    // Có cả hai dấu: dấu sau cùng là thập phân, dấu còn lại phải phân cách nghìn đúng nhóm 3
    const dec = lastDot > lastComma ? '.' : ',';
    const grp = dec === '.' ? ',' : '.';
    const i = s.lastIndexOf(dec);
    intPart = s.slice(0, i);
    fracPart = s.slice(i + 1);
    if (fracPart.includes(grp) || !GROUPED(grp).test(intPart) || !/^\d+$/.test(fracPart)) {
      return { error: 'sai định dạng số' };
    }
    intPart = intPart.split(grp).join('');
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = s.split(sep);
    if (parts.length > 2) {
      if (!GROUPED(sep).test(s)) return { error: 'sai định dạng số' };
      intPart = parts.join('');
    } else {
      [intPart, fracPart] = parts;
      if (intPart === '' || fracPart === '') return { error: 'sai định dạng số' };
      if (fracPart.length === 3 && !/^0+$/.test(intPart)) {
        if (isMoney && intPart.length <= 3) { intPart += fracPart; fracPart = ''; }
        else {
          const dec = `${intPart},${fracPart.replace(/0+$/, '') || '0'}`;
          return { error: `"${raw.trim()}" không rõ dấu "${sep}" là phân cách nghìn hay thập phân (ghi ${intPart}${fracPart} hoặc ${dec})` };
        }
      }
    }
  } else {
    intPart = s;
  }

  const n = Number(`${sign}${intPart}${fracPart ? '.' + fracPart : ''}`);
  return Number.isFinite(n) ? { value: n } : { error: 'không phải kiểu số' };
}
