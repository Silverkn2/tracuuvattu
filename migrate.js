const Database = require('better-sqlite3');
const { PrismaClient } = require('@prisma/client');

async function migrateData() {
  console.log('Starting data migration from SQLite to Supabase Postgres...');
  const prisma = new PrismaClient();
  const db = new Database('../backend/tracuuvattu.db', { readonly: true });

  try {
    // 1. Users
    console.log('Migrating users...');
    const users = db.prepare('SELECT * FROM users').all();
    for (const u of users) {
      // Postgres auto-increments don't need explicit ID unless we want to keep them.
      // We should keep them to maintain relationships if any, but let's just insert with id to preserve foreign keys (if audit logs use it).
      // Wait, Prisma doesn't allow inserting into autoincrement ID directly on postgres unless we use createMany or raw. Actually `create` allows `id` if it's provided in Prisma.
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: {
          id: u.id,
          username: u.username,
          password_hash: u.password_hash,
          role: u.role,
          is_active: u.is_active === 1,
          created_at: u.created_at ? new Date(u.created_at) : null
        }
      });
    }
    console.log(`Migrated ${users.length} users.`);

    // 2. Materials
    console.log('Migrating materials...');
    const materials = db.prepare('SELECT * FROM materials').all();
    const materialChunks = [];
    for (let i = 0; i < materials.length; i += 100) {
      materialChunks.push(materials.slice(i, i + 100));
    }
    
    let materialCount = 0;
    for (const chunk of materialChunks) {
      for (const m of chunk) {
        await prisma.material.upsert({
          where: { id: m.id },
          update: {},
          create: {
            id: m.id,
            ma_vat_tu: m.ma_vat_tu,
            ten_vat_tu: m.ten_vat_tu,
            ten_vat_tu_chuan_hoa: m.ten_vat_tu_chuan_hoa,
            thong_so: m.thong_so,
            thong_so_chuan_hoa: m.thong_so_chuan_hoa,
            don_vi_tinh: m.don_vi_tinh,
            so_luong: m.so_luong,
            don_gia: m.don_gia,
            thanh_tien: m.thanh_tien,
            hang_san_xuat: m.hang_san_xuat,
            model: m.model,
            xuat_xu: m.xuat_xu,
            nha_cung_cap: m.nha_cung_cap,
            nhom_vat_tu: m.nhom_vat_tu,
            loai_vat_tu: m.loai_vat_tu,
            thiet_bi_su_dung: m.thiet_bi_su_dung,
            vi_tri_kho: m.vi_tri_kho,
            day: m.day,
            ke: m.ke,
            tang: m.tang,
            o: m.o,
            so_lo: m.so_lo,
            so_serial: m.so_serial,
            ngay_nhap_kho: m.ngay_nhap_kho ? new Date(m.ngay_nhap_kho) : null,
            han_bao_hanh: m.han_bao_hanh ? new Date(m.han_bao_hanh) : null,
            tinh_trang: m.tinh_trang,
            ghi_chu: m.ghi_chu,
            hinh_anh: m.hinh_anh,
            tai_lieu: m.tai_lieu,
            nguon_du_lieu: m.nguon_du_lieu,
            file_nguon: m.file_nguon,
            sheet_nguon: m.sheet_nguon,
            dong_nguon: m.dong_nguon,
            ngay_tao: m.ngay_tao ? new Date(m.ngay_tao) : null,
            ngay_cap_nhat: m.ngay_cap_nhat ? new Date(m.ngay_cap_nhat) : null,
            nguoi_tao: m.nguoi_tao,
            nguoi_cap_nhat: m.nguoi_cap_nhat,
            is_deleted: m.is_deleted === 1
          }
        });
        materialCount++;
      }
      console.log(`Migrated ${materialCount}/${materials.length} materials...`);
    }

    // Update auto-increment sequences in Postgres to prevent future insert errors
    console.log('Updating Postgres sequences...');
    await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX(id) FROM users) + 1);`);
    await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('materials', 'id'), (SELECT MAX(id) FROM materials) + 1);`);

    console.log('Migration completed successfully!');
  } catch (error) {
    console.error('Migration failed:', error);
  } finally {
    db.close();
    await prisma.$disconnect();
  }
}

migrateData();
