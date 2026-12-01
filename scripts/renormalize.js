/**
 * Tính lại ten_vat_tu_chuan_hoa / thong_so_chuan_hoa cho toàn bộ vật tư
 * theo quy tắc mới (có đổi đ → d, gom khoảng trắng) — khớp src/lib/text.ts.
 *
 *   node scripts/renormalize.js           # chạy thử, chỉ đếm số dòng sẽ đổi
 *   node scripts/renormalize.js --apply   # ghi vào CSDL
 */
// Prisma Client tự nạp DATABASE_URL từ .env
const { PrismaClient } = require('@prisma/client');

function normalizeText(text) {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

async function main() {
  const apply = process.argv.includes('--apply');
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.material.findMany({
      select: { id: true, ten_vat_tu: true, thong_so: true, ten_vat_tu_chuan_hoa: true, thong_so_chuan_hoa: true },
    });
    const changes = rows
      .map((r) => ({ id: r.id, ten: normalizeText(r.ten_vat_tu), ts: normalizeText(r.thong_so), r }))
      .filter((c) => c.ten !== (c.r.ten_vat_tu_chuan_hoa || '') || c.ts !== (c.r.thong_so_chuan_hoa || ''));

    console.log(`Tổng ${rows.length} vật tư, cần cập nhật ${changes.length}.`);
    if (!apply) {
      console.log('Chạy thử — chưa ghi. Thêm --apply để cập nhật.');
      return;
    }
    for (let i = 0; i < changes.length; i += 100) {
      const chunk = changes.slice(i, i + 100);
      await prisma.$transaction(
        chunk.map((c) =>
          prisma.material.update({
            where: { id: c.id },
            data: { ten_vat_tu_chuan_hoa: c.ten, thong_so_chuan_hoa: c.ts },
          }),
        ),
      );
      console.log(`Đã cập nhật ${Math.min(i + 100, changes.length)}/${changes.length}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
