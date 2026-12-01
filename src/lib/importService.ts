import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { storage } from '@/lib/supabase';
import {
  codeKey, normalizedOf, ImportError, IMPORT_NUMBER_FIELDS,
  type ImportField, type ImportMode, type ParsedRow,
} from '@/lib/importRows';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Đường dẫn file tạm trên Storage; chặn file_id/filename bị chỉnh sửa (vd "../"). */
export function uploadPath(fileId: string | null, filename: string | null): string {
  if (!fileId || !UUID_RE.test(fileId)) throw new ImportError('file_id không hợp lệ');
  if (!filename || /[\\/]/.test(filename)) throw new ImportError('Tên file không hợp lệ');
  return `tmp_uploads/${fileId}_${filename}`;
}

export async function downloadUpload(path: string): Promise<Buffer> {
  const { data, error } = await storage().download(path);
  if (error || !data) throw new ImportError('Không tìm thấy file đã tải lên');
  return Buffer.from(await data.arrayBuffer());
}

export type ImportPlan = {
  toInsert: number;   // mã chưa có trong hệ thống
  toUpdate: number;   // mã đang có (sẽ cập nhật ở chế độ upsert/replace, bỏ qua ở append)
  toRestore: number;  // mã thuộc vật tư đã xóa mềm → khôi phục
  toSkip: number;     // append: mã đã có, bỏ qua
  toDelete: number;   // replace: vật tư đang có nhưng không có trong file → xóa mềm
  existingCodes: string[]; // mẫu các mã đã có (tối đa 20) để hiển thị
};

type CodeStatus = { ma_vat_tu: string | null; is_deleted: boolean | null }[];

/** Đọc mã + trạng thái xóa của toàn bộ vật tư (một truy vấn, dùng chung cho nhiều kế hoạch). */
export function loadCodeStatus(): Promise<CodeStatus> {
  return prisma.material.findMany({ select: { ma_vat_tu: true, is_deleted: true } });
}

/** So các dòng hợp lệ với CSDL để biết sẽ thêm/cập nhật/bỏ qua/xóa bao nhiêu. */
export async function planImport(valid: ParsedRow[], mode: ImportMode, preloaded?: CodeStatus): Promise<ImportPlan> {
  const codes = valid.map((r) => String(r.data.ma_vat_tu));
  const keys = new Set(codes.map(codeKey));
  const all = preloaded ?? (await loadCodeStatus());

  const status = new Map<string, boolean>(); // key -> is_deleted
  for (const m of all) if (m.ma_vat_tu) status.set(codeKey(m.ma_vat_tu), !!m.is_deleted);

  let toInsert = 0, toUpdate = 0, toRestore = 0;
  const existingCodes: string[] = [];
  for (const c of codes) {
    const s = status.get(codeKey(c));
    if (s === undefined) toInsert++;
    else if (s) toRestore++;
    else { toUpdate++; if (existingCodes.length < 20) existingCodes.push(c); }
  }
  const toDelete = mode === 'replace'
    ? all.filter((m) => !m.is_deleted && m.ma_vat_tu && !keys.has(codeKey(m.ma_vat_tu))).length
    : 0;

  return {
    toInsert,
    toUpdate: mode === 'append' ? 0 : toUpdate,
    toRestore,
    toSkip: mode === 'append' ? toUpdate : 0,
    toDelete,
    existingCodes,
  };
}

export type ImportResult = { inserted: number; updated: number; restored: number; skipped: number; deleted: number };

const BATCH = 300;

/**
 * D2: ghi toàn bộ trong MỘT transaction — lỗi ở bất kỳ bước nào thì không có gì thay đổi.
 *  - append : thêm mã mới; khôi phục mã đã xóa mềm; bỏ qua mã đang có.
 *  - upsert : thêm mã mới; cập nhật mã đang có; khôi phục mã đã xóa mềm.
 *  - replace: như upsert, rồi XÓA MỀM các vật tư đang có nhưng không có trong file.
 * Cập nhật chỉ ghi các cột được ánh xạ; ô trống giữ nguyên giá trị cũ. Ảnh, id, lịch sử được giữ.
 */
export async function applyImport(opts: {
  valid: ParsedRow[];
  mappedFields: ImportField[];
  mode: ImportMode;
  username: string;
  source: string;
}): Promise<ImportResult> {
  const { valid, mode, username, source } = opts;

  // Mã trong CSDL có thể khác hoa/thường so với file → dùng đúng mã đang lưu để ON CONFLICT khớp
  const stored = await prisma.material.findMany({ select: { ma_vat_tu: true } });
  const canonical = new Map<string, string>();
  for (const m of stored) if (m.ma_vat_tu) canonical.set(codeKey(m.ma_vat_tu), m.ma_vat_tu);

  const cols = Array.from(new Set<string>([
    ...opts.mappedFields, 'ten_vat_tu_chuan_hoa', 'thong_so_chuan_hoa',
  ])).filter((c) => c !== 'ma_vat_tu');
  const isNum = (c: string) => (IMPORT_NUMBER_FIELDS as readonly string[]).includes(c);

  const records = valid.map((r) => {
    const code = String(r.data.ma_vat_tu);
    const values: Record<string, unknown> = { ...r.data, ...normalizedOf(r.data) };
    return { code: canonical.get(codeKey(code)) ?? code, values };
  });

  return prisma.$transaction(async (tx) => {
    let inserted = 0, updated = 0, restored = 0;
    const before = new Map<string, boolean>();
    for (const m of await tx.material.findMany({ select: { ma_vat_tu: true, is_deleted: true } })) {
      if (m.ma_vat_tu) before.set(m.ma_vat_tu, !!m.is_deleted);
    }

    const insertCols = ['ma_vat_tu', ...cols, 'nguon_du_lieu', 'nguoi_tao', 'nguoi_cap_nhat', 'ngay_cap_nhat', 'is_deleted'];
    const updateSet = Prisma.join(
      [
        ...cols.map((c) => Prisma.raw(`"${c}" = COALESCE(EXCLUDED."${c}", materials."${c}")`)),
        Prisma.raw(`"nguon_du_lieu" = EXCLUDED."nguon_du_lieu"`),
        Prisma.raw(`"nguoi_cap_nhat" = EXCLUDED."nguoi_cap_nhat"`),
        Prisma.raw(`"ngay_cap_nhat" = now()`),
        Prisma.raw(`"is_deleted" = false`),
      ],
      ', ',
    );
    // append: chỉ đụng tới bản ghi đã xóa mềm (khôi phục); bản ghi đang dùng thì bỏ qua
    const conflictWhere = mode === 'append' ? Prisma.sql`WHERE materials."is_deleted" = true` : Prisma.empty;

    for (let i = 0; i < records.length; i += BATCH) {
      const chunk = records.slice(i, i + BATCH);
      const rowsSql = chunk.map((rec) => {
        const vals = [
          Prisma.sql`${rec.code}`,
          ...cols.map((c) => {
            const v = rec.values[c] ?? null;
            if (isNum(c)) return Prisma.sql`${v}::double precision`;
            return Prisma.sql`${v}::text`;
          }),
          Prisma.sql`${source}`, Prisma.sql`${username}`, Prisma.sql`${username}`, Prisma.sql`now()`, Prisma.sql`false`,
        ];
        return Prisma.sql`(${Prisma.join(vals)})`;
      });

      await tx.$executeRaw`
        INSERT INTO materials (${Prisma.raw(insertCols.map((c) => `"${c}"`).join(', '))})
        VALUES ${Prisma.join(rowsSql)}
        ON CONFLICT ("ma_vat_tu") DO UPDATE SET ${updateSet} ${conflictWhere}`;

      for (const rec of chunk) {
        const s = before.get(rec.code);
        if (s === undefined) inserted++;
        else if (s) restored++;
        else if (mode !== 'append') updated++;
      }
    }

    // Dòng thêm mới có ô số lượng trống → 0 (mặc định của cột chỉ áp dụng khi không truyền cột)
    const codes = records.map((r) => r.code);
    await tx.$executeRaw`UPDATE materials SET so_luong = 0 WHERE so_luong IS NULL AND ma_vat_tu = ANY(${codes}::text[])`;

    let deleted = 0;
    if (mode === 'replace') {
      deleted = await tx.$executeRaw`
        UPDATE materials
        SET is_deleted = true, nguoi_cap_nhat = ${username}, ngay_cap_nhat = now()
        WHERE is_deleted = false AND (ma_vat_tu IS NULL OR NOT (ma_vat_tu = ANY(${codes}::text[])))`;
    }

    const skipped = mode === 'append' ? records.length - inserted - restored : 0;
    return { inserted, updated, restored, skipped, deleted };
  }, { timeout: 120_000, maxWait: 15_000 });
}
