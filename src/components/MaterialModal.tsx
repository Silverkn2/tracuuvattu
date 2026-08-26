import React from "react";
import { X } from "lucide-react";

interface Material {
  id: number;
  ma_vat_tu: string;
  ten_vat_tu: string;
  thong_so: string;
  don_vi_tinh: string;
  so_luong: number;
  hang_san_xuat: string;
  nhom_vat_tu?: string;
  vi_tri_kho?: string;
  hinh_anh?: string;
}

interface MaterialModalProps {
  material: Material | null;
  onClose: () => void;
}

import { useAuth } from "@/lib/AuthContext";

export default function MaterialModal({ material, onClose }: MaterialModalProps) {
  const { user } = useAuth();
  
  if (!material) return null;

  let hasMaterialsPerm = user?.role === 'Admin';
  if (!hasMaterialsPerm && user?.role === 'User' && user.permissions) {
    let perms: string[] = [];
    if (Array.isArray(user.permissions)) perms = user.permissions;
    else if (typeof user.permissions === 'string') {
      try { perms = JSON.parse(user.permissions); } catch(e){}
    }
    if (perms.includes('materials')) hasMaterialsPerm = true;
  }

  return (
    <div style={{
      position: "fixed",
      top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: "rgba(0,0,0,0.5)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1000,
      padding: "1rem"
    }} onClick={onClose}>
      <div 
        style={{
          backgroundColor: "white",
          borderRadius: "0.75rem",
          width: "100%",
          maxWidth: "600px",
          boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)",
          overflow: "hidden"
        }}
        onClick={e => e.stopPropagation()} // Prevent clicking inside from closing
      >
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "1rem 1.5rem",
          borderBottom: "1px solid #e2e8f0",
          backgroundColor: "#f8fafc"
        }}>
          <h3 style={{ margin: 0, color: "#1e293b", fontSize: "1.25rem", fontWeight: 600 }}>Chi tiết Vật tư</h3>
          <button 
            onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b", padding: "0.25rem" }}
          >
            <X size={20} />
          </button>
        </div>
        
        <div style={{ padding: "1.5rem" }}>
          <div style={{ marginBottom: "1.5rem", display: "flex", gap: "1rem" }}>
            <div style={{ flex: 1 }}>
              <div style={{ color: "#64748b", fontSize: "0.875rem", marginBottom: "0.25rem" }}>Tên vật tư, thiết bị</div>
              <div style={{ fontSize: "1.125rem", fontWeight: 600, color: "#0f172a" }}>{material.ten_vat_tu}</div>
              {material.ma_vat_tu && (
                <span style={{ 
                  display: "inline-block",
                  backgroundColor: "#eff6ff", 
                  color: "#2563eb", 
                  padding: "0.25rem 0.5rem", 
                  borderRadius: "0.25rem", 
                  fontSize: "0.75rem",
                  fontWeight: 500,
                  marginTop: "0.5rem"
                }}>
                  Mã: {material.ma_vat_tu}
                </span>
              )}
            </div>
            
            <div style={{ flex: 1 }}>
              <div style={{ color: "#64748b", fontSize: "0.875rem", marginBottom: "0.5rem", fontWeight: 500 }}>Ảnh vật tư ({material.hinh_anh ? material.hinh_anh.split(',').length : 0}/5)</div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                {material.hinh_anh && material.hinh_anh.split(',').map((imgUrl, idx) => (
                  <div key={idx} style={{ 
                    width: "80px", height: "80px", 
                    backgroundColor: "#f1f5f9", 
                    borderRadius: "0.5rem", 
                    border: "1px solid #cbd5e1",
                    overflow: "hidden", position: "relative"
                  }}>
                    <img 
                      src={imgUrl} 
                      alt={`Ảnh ${idx+1}`} 
                      style={{ width: "100%", height: "100%", objectFit: "cover" }} 
                    />
                  </div>
                ))}
                
                {(hasMaterialsPerm && (!material.hinh_anh || material.hinh_anh.split(',').length < 5)) && (
                  <label style={{ 
                    width: "80px", height: "80px", 
                    backgroundColor: "#f8fafc", 
                    borderRadius: "0.5rem", 
                    border: "1px dashed #cbd5e1",
                    display: "flex", flexDirection: "column",
                    alignItems: "center", justifyContent: "center",
                    cursor: "pointer", color: "#64748b"
                  }}>
                    <span style={{ fontSize: "1.25rem", marginBottom: "0.125rem" }}>+</span>
                    <span style={{ fontSize: "0.65rem" }}>Thêm ảnh</span>
                    <input 
                      type="file" 
                      accept="image/*,.png,.jpg,.jpeg" 
                      multiple
                      style={{ display: "none" }} 
                      onChange={async (e) => {
                        if (!e.target.files || e.target.files.length === 0) return;
                        
                        const currentCount = material.hinh_anh ? material.hinh_anh.split(',').length : 0;
                        if (currentCount + e.target.files.length > 5) {
                          alert(`Chỉ được tải lên tối đa 5 ảnh. Bạn chỉ có thể chọn thêm ${5 - currentCount} ảnh.`);
                          return;
                        }
                        
                        const formData = new FormData();
                        for (let i = 0; i < e.target.files.length; i++) {
                          formData.append("files", e.target.files[i]);
                        }
                        
                        const token = document.cookie.split('token=')[1]?.split(';')[0];
                        try {
                          const response = await fetch(`/api/materials/${material.id}/image`, {
                            method: "POST",
                            headers: token ? { "Authorization": `Bearer ${token}` } : {},
                            body: formData
                          });
                          if(response.ok) {
                            alert("Đã tải ảnh lên thành công! Vui lòng tải lại trang.");
                          }
                        } catch(err) {
                          alert("Lỗi tải ảnh!");
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          <div style={{ 
            backgroundColor: "#f8fafc", 
            border: "1px solid #e2e8f0", 
            borderRadius: "0.5rem",
            padding: "1rem",
            marginBottom: "1.5rem"
          }}>
            <div style={{ color: "#0f172a", fontSize: "0.875rem", fontWeight: 600, marginBottom: "0.5rem" }}>
              Thông số kỹ thuật
            </div>
            <div style={{ color: "#334155", fontSize: "0.95rem", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
              {material.thong_so || <span style={{ fontStyle: "italic", color: "#94a3b8" }}>Không có dữ liệu thông số</span>}
            </div>
          </div>

          <div style={{ 
            display: "grid", 
            gridTemplateColumns: "1fr 1fr", 
            gap: "1rem",
            fontSize: "0.9rem"
          }}>
            <div>
              <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Nhóm vật tư</div>
              <div style={{ fontWeight: 500 }}>{material.nhom_vat_tu || "-"}</div>
            </div>
            <div>
              <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Hãng sản xuất</div>
              <div style={{ fontWeight: 500 }}>{material.hang_san_xuat || "-"}</div>
            </div>
            <div>
              <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Đơn vị tính</div>
              <div style={{ fontWeight: 500 }}>{material.don_vi_tinh || "-"}</div>
            </div>
            <div>
              <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Số lượng hiện có</div>
              <div style={{ fontWeight: 600, color: "#059669" }}>{material.so_luong}</div>
            </div>
            {material.vi_tri_kho && (
              <div>
                <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Vị trí kho</div>
                <div style={{ fontWeight: 500 }}>{material.vi_tri_kho}</div>
              </div>
            )}
          </div>
        </div>
        
        <div style={{
          padding: "1rem 1.5rem",
          borderTop: "1px solid #e2e8f0",
          textAlign: "right"
        }}>
          <button 
            onClick={onClose}
            style={{ 
              backgroundColor: "#2563eb", 
              color: "white", 
              border: "none", 
              borderRadius: "0.375rem", 
              padding: "0.5rem 1rem", 
              fontWeight: 500,
              cursor: "pointer"
            }}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
