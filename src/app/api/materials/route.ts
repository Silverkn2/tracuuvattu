import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/guard';
import { normalizeText } from '@/lib/text';
import { pickMaterialInput, withNormalized, findByCode, isUniqueViolation, MaterialInputError } from '@/lib/materialFields';
import { parseNumber } from '@/lib/number';

const INSENSITIVE = 'insensitive' as const;

// ---------- Bộ lọc nâng cao (B4): chỉ cột/toán tử nằm trong danh sách cho phép ----------
type ColType = 'text' | 'number';
const FILTER_COLUMNS: Record<string, { type: ColType; normalizedColumn?: string }> = {
  ma_vat_tu: { type: 'text' },
  ten_vat_tu: { type: 'text', normalizedColumn: 'ten_vat_tu_chuan_hoa' },
  thong_so: { type: 'text', normalizedColumn: 'thong_so_chuan_hoa' },
  nhom_vat_tu: { type: 'text' },
  hang_san_xuat: { type: 'text' },
  don_vi_tinh: { type: 'text' },
  vi_tri_kho: { type: 'text' },
  so_luong: { type: 'number' },
};

function buildFilterCondition(rule: unknown): Prisma.MaterialWhereInput | null {
  if (!rule || typeof rule !== 'object') return null;
  const { column, operator, value } = rule as Record<string, unknown>;
  if (typeof column !== 'string' || typeof operator !== 'string') return null;
  const def = FILTER_COLUMNS[column];
  if (!def || value === undefined || value === null || String(value).trim() === '') return null;
  const raw = String(value).trim();

  if (def.type === 'number') {
    const parsed = parseNumber(raw);
    if ('error' in parsed || parsed.value === null) return null;
    const n = parsed.value;
    const ops: Record<string, Prisma.FloatNullableFilter> = {
      '=': { equals: n }, 'equals': { equals: n },
      '>': { gt: n }, '<': { lt: n }, '>=': { gte: n }, '<=': { lte: n },
      '!=': { not: n },
    };
    const f = ops[operator];
    return f ? ({ [column]: f } as Prisma.MaterialWhereInput) : null;
  }

  // Cột văn bản: "chứa" trên tên/thông số dùng cột đã chuẩn hóa để bỏ dấu
  if (operator === 'contains' && def.normalizedColumn) {
    return { [def.normalizedColumn]: { contains: normalizeText(raw) } } as Prisma.MaterialWhereInput;
  }
  const ops: Record<string, Prisma.StringNullableFilter> = {
    contains: { contains: raw, mode: INSENSITIVE },
    equals: { equals: raw, mode: INSENSITIVE },
    starts_with: { startsWith: raw, mode: INSENSITIVE },
    '!=': { not: { equals: raw }, mode: INSENSITIVE },
  };
  const f = ops[operator];
  return f ? ({ [column]: f } as Prisma.MaterialWhereInput) : null;
}

// ---------- Tìm kiếm & xếp hạng (S1–S3) ----------
type ScoreFields = {
  id: number;
  ma_vat_tu: string | null;
  model: string | null;
  hang_san_xuat: string | null;
  ten_vat_tu_chuan_hoa: string | null;
  thong_so_chuan_hoa: string | null;
};

function computeSearchScore(m: ScoreFields, qLower: string, qNorm: string): number {
  let score = 0;
  const ma = m.ma_vat_tu?.toLowerCase() ?? '';
  const model = m.model?.toLowerCase() ?? '';
  const hang = m.hang_san_xuat?.toLowerCase() ?? '';
  const ten = m.ten_vat_tu_chuan_hoa ?? '';
  const ts = m.thong_so_chuan_hoa ?? '';

  if (ma === qLower) score += 150;
  else if (ma.startsWith(qLower)) score += 110;
  else if (ma.includes(qLower)) score += 100;
  if (model === qLower) score += 90;
  else if (model.includes(qLower)) score += 45;
  if (ten === qNorm) score += 80;
  else if (ten.startsWith(qNorm)) score += 65;
  else if (ten.includes(qNorm)) score += 50;
  if (hang.includes(qLower)) score += 20;
  if (ts.includes(qNorm)) score += 10;
  return score;
}

const MAX_RANKED_CANDIDATES = 5000;

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request, ['search', 'materials', 'import']);
    if (auth.error) return auth.error;

    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1') || 1);
    const size = Math.min(200, Math.max(1, parseInt(url.searchParams.get('size') || '20') || 20));
    const q = url.searchParams.get('q')?.trim() || '';
    const nhom_vat_tu = url.searchParams.get('nhom_vat_tu');
    const hang_san_xuat = url.searchParams.get('hang_san_xuat');
    const advanced_filters = url.searchParams.get('advanced_filters');

    // is_deleted luôn nằm trong AND, không bị bộ lọc của client ghi đè
    const and: Prisma.MaterialWhereInput[] = [{ is_deleted: false }];

    const qNorm = normalizeText(q);
    if (q) {
      and.push({
        OR: [
          { ma_vat_tu: { contains: q, mode: INSENSITIVE } },
          { model: { contains: q, mode: INSENSITIVE } },
          { hang_san_xuat: { contains: q, mode: INSENSITIVE } },
          { ten_vat_tu_chuan_hoa: { contains: qNorm } },
          { thong_so_chuan_hoa: { contains: qNorm } },
        ],
      });
    }
    if (nhom_vat_tu) and.push({ nhom_vat_tu });
    if (hang_san_xuat) and.push({ hang_san_xuat });

    if (advanced_filters) {
      let rules: unknown;
      try {
        rules = JSON.parse(advanced_filters);
      } catch {
        return NextResponse.json({ detail: 'advanced_filters không hợp lệ' }, { status: 400 });
      }
      if (Array.isArray(rules)) {
        for (const r of rules.slice(0, 20)) {
          const cond = buildFilterCondition(r);
          if (cond) and.push(cond);
        }
      }
    }

    const where: Prisma.MaterialWhereInput = { AND: and };
    const total = await prisma.material.count({ where });

    // Không có từ khóa: phân trang trực tiếp trên DB
    if (!q) {
      const items = await prisma.material.findMany({
        where,
        skip: (page - 1) * size,
        take: size,
        orderBy: [{ ten_vat_tu_chuan_hoa: 'asc' }, { id: 'asc' }],
      });
      return NextResponse.json({ items, total, page, size });
    }

    // Có từ khóa (S3): xếp hạng TOÀN BỘ kết quả khớp, rồi mới cắt trang
    const candidates = await prisma.material.findMany({
      where,
      select: {
        id: true, ma_vat_tu: true, model: true, hang_san_xuat: true,
        ten_vat_tu_chuan_hoa: true, thong_so_chuan_hoa: true,
      },
      take: MAX_RANKED_CANDIDATES,
    });
    const qLower = q.toLowerCase();
    candidates.sort(
      (a, b) =>
        computeSearchScore(b, qLower, qNorm) - computeSearchScore(a, qLower, qNorm) ||
        (a.ten_vat_tu_chuan_hoa ?? '').localeCompare(b.ten_vat_tu_chuan_hoa ?? '') ||
        a.id - b.id,
    );
    const pageIds = candidates.slice((page - 1) * size, page * size).map((c) => c.id);
    const rows = await prisma.material.findMany({ where: { id: { in: pageIds } } });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const items = pageIds.map((id) => byId.get(id)).filter(Boolean);

    return NextResponse.json({ items, total, page, size });
  } catch (error) {
    console.error('Error fetching materials:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, 'materials');
    if (auth.error) return auth.error;
    const { user } = auth;

    // B3: chỉ nhận các trường nghiệp vụ cho phép
    const input = pickMaterialInput(await request.json());

    // D1: mã vật tư bắt buộc và duy nhất
    const code = typeof input.ma_vat_tu === 'string' ? input.ma_vat_tu : '';
    if (!code) return NextResponse.json({ detail: 'Mã vật tư là bắt buộc' }, { status: 400 });
    if (!input.ten_vat_tu) return NextResponse.json({ detail: 'Tên vật tư là bắt buộc' }, { status: 400 });

    const existing = await findByCode(code);
    if (existing && !existing.is_deleted) {
      return NextResponse.json({ detail: `Mã vật tư "${existing.ma_vat_tu}" đã tồn tại`, existing_id: existing.id }, { status: 409 });
    }

    let material;
    if (existing) {
      // Mã thuộc vật tư đã xóa mềm → khôi phục bản ghi đó với dữ liệu mới (giữ id, ảnh, lịch sử)
      const data = { ...withNormalized(input), is_deleted: false, nguoi_cap_nhat: user.username } as Prisma.MaterialUpdateInput;
      material = await prisma.material.update({ where: { id: existing.id }, data });
      await prisma.auditLog.create({
        data: { user_id: user.id, action: 'RESTORE', table_name: 'materials', record_id: material.id,
          old_values: JSON.stringify(existing), new_values: JSON.stringify(data) },
      });
    } else {
      const data = { ...withNormalized(input), nguoi_tao: user.username } as Prisma.MaterialCreateInput;
      material = await prisma.material.create({ data });
      await prisma.auditLog.create({
        data: { user_id: user.id, action: 'CREATE', table_name: 'materials', record_id: material.id,
          new_values: JSON.stringify(data) },
      });
    }

    return NextResponse.json(material, { status: existing ? 200 : 201 });
  } catch (error) {
    if (error instanceof MaterialInputError) {
      return NextResponse.json({ detail: error.message }, { status: 400 });
    }
    if (isUniqueViolation(error)) {
      return NextResponse.json({ detail: 'Mã vật tư đã tồn tại' }, { status: 409 });
    }
    console.error('Error creating material:', error);
    return NextResponse.json({ detail: 'Internal server error' }, { status: 500 });
  }
}
