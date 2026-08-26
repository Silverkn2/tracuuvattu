"use client";

import { useState, useEffect } from "react";
import AppLayout from "@/components/Layout";
import MaterialModal from "@/components/MaterialModal";
import AdvancedFilter, { FilterRule } from "@/components/AdvancedFilter";
import api from "@/lib/api";
import styles from "./materials.module.css";
import { Plus, Edit2, Trash2, Upload } from "lucide-react";
import Link from "next/link";

interface Material {
  id: number;
  ma_vat_tu: string;
  ten_vat_tu: string;
  thong_so: string;
  don_vi_tinh: string;
  so_luong: number;
  hang_san_xuat: string;
  nhom_vat_tu: string;
  vi_tri_kho: string;
  hinh_anh?: string;
}

import { useAuth } from "@/lib/AuthContext";

export default function MaterialsPage() {
  const { user } = useAuth();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const size = 10;
  
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  
  const [advancedFilters, setAdvancedFilters] = useState<FilterRule[]>([]);

  let hasImportPerm = user?.role === 'Admin';
  let hasMaterialsPerm = user?.role === 'Admin';

  if (user?.role === 'User' && user.permissions) {
    let perms: string[] = [];
    if (Array.isArray(user.permissions)) perms = user.permissions;
    else if (typeof user.permissions === 'string') {
      try { perms = JSON.parse(user.permissions); } catch(e){}
    }
    if (perms.includes('import')) hasImportPerm = true;
    if (perms.includes('materials')) hasMaterialsPerm = true;
  }

  const fetchMaterials = async () => {
    setLoading(true);
    try {
      let url = `/materials/?page=${page}&size=${size}`;
      if (advancedFilters.length > 0) {
        url += `&advanced_filters=${encodeURIComponent(JSON.stringify(advancedFilters))}`;
      }
      
      const res = await api.get(url);
      setMaterials(res.data.items);
      setTotal(res.data.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaterials();
  }, [page, advancedFilters]);

  const handleDelete = async (id: number) => {
    if (confirm("Bạn có chắc chắn muốn xóa vật tư này (Xóa mềm)?")) {
      try {
        await api.delete(`/materials/${id}`);
        fetchMaterials();
      } catch (err) {
        console.error(err);
        alert("Xóa thất bại!");
      }
    }
  };

  return (
    <AppLayout title="Danh mục Vật tư">
      <div className={styles.container}>
        <div className={styles.header}>
          <h2>Quản lý danh sách Vật tư</h2>
          <div className={styles.actions}>
            {hasMaterialsPerm && (
              <label className={styles.btnSecondary} style={{ cursor: "pointer" }}>
              <Upload size={16} /> Tải ảnh hàng loạt
              <input 
                type="file" 
                multiple 
                accept="image/*,.png,.jpg,.jpeg" 
                style={{ display: "none" }} 
                onChange={async (e) => {
                  if (!e.target.files || e.target.files.length === 0) return;
                  const formData = new FormData();
                  for (let i = 0; i < e.target.files.length; i++) {
                    formData.append("files", e.target.files[i]);
                  }
                  try {
                    const token = document.cookie.split('token=')[1]?.split(';')[0];
                    const response = await fetch("/api/materials/bulk-images", {
                      method: "POST",
                      headers: token ? { "Authorization": `Bearer ${token}` } : {},
                      body: formData
                    });
                    const result = await response.json();
                    if(response.ok) {
                      alert(`Đã tải lên ${result.success_count} ảnh thành công! ${result.errors.length > 0 ? `\nLỗi ${result.errors.length} file không khớp mã.` : ''}`);
                      fetchMaterials();
                    }
                  } catch(err) {
                    alert("Lỗi tải ảnh!");
                  }
                }}
              />
            </label>
            )}
            {hasImportPerm && (
            <button className={styles.btnSecondary} onClick={() => window.location.href = '/dashboard/import'}>
              <Upload size={16} /> Import Excel
            </button>
            )}
            {hasMaterialsPerm && (
            <button className={styles.btnPrimary}>
              <Plus size={16} /> Thêm mới
            </button>
            )}
          </div>
        </div>

        <AdvancedFilter 
          onApply={(filters) => {
            setAdvancedFilters(filters);
            setPage(1);
          }} 
        />

        <div className={styles.tableWrapper}>
          {loading ? (
            <div style={{ padding: "2rem", textAlign: "center" }}>Đang tải dữ liệu...</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Mã VT</th>
                  <th>Tên Vật tư</th>
                  <th>Thông số kỹ thuật</th>
                  <th>Nhóm</th>
                  <th>ĐVT</th>
                  <th>Số lượng</th>
                  <th>Hãng SX</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {materials.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: "center", padding: "2rem" }}>Chưa có dữ liệu</td>
                  </tr>
                ) : (
                  materials.map((m) => (
                    <tr 
                      key={m.id} 
                      onClick={() => setSelectedMaterial(m)}
                      style={{ cursor: "pointer" }}
                    >
                      <td>
                        {m.ma_vat_tu ? (
                          <span className={styles.badge}>{m.ma_vat_tu}</span>
                        ) : (
                          <span style={{ color: "#94a3b8", fontStyle: "italic", fontSize: "0.875rem" }}>Chưa có mã</span>
                        )}
                      </td>
                      <td style={{ fontWeight: 500 }}>
                        {m.ten_vat_tu}
                        {m.hinh_anh && <span style={{ marginLeft: "0.5rem", fontSize: "0.875rem" }} title="Có ảnh">🖼️</span>}
                      </td>
                      <td style={{ color: "#64748b", fontSize: "0.875rem", maxWidth: "200px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {m.thong_so ? m.thong_so : "-"}
                      </td>
                      <td>{m.nhom_vat_tu}</td>
                      <td>{m.don_vi_tinh}</td>
                      <td>{m.so_luong}</td>
                      <td>{m.hang_san_xuat}</td>
                      <td onClick={e => e.stopPropagation()}>
                        {hasMaterialsPerm ? (
                          <div className={styles.actionButtons}>
                            <button className={styles.iconBtnEdit} title="Sửa">
                              <Edit2 size={16} />
                            </button>
                            <button className={styles.iconBtnDelete} title="Xóa" onClick={() => handleDelete(m.id)}>
                              <Trash2 size={16} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Không có quyền</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.pagination}>
          <span>Tổng số: {total} bản ghi</span>
          <div className={styles.pageControls}>
            <button 
              disabled={page === 1} 
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className={styles.pageBtn}
            >
              Trang trước
            </button>
            <span>Trang {page} / {Math.ceil(total / size) || 1}</span>
            <button 
              disabled={page >= Math.ceil(total / size)} 
              onClick={() => setPage(p => p + 1)}
              className={styles.pageBtn}
            >
              Trang sau
            </button>
          </div>
        </div>
      </div>

      <MaterialModal 
        material={selectedMaterial} 
        onClose={() => setSelectedMaterial(null)} 
      />
    </AppLayout>
  );
}
