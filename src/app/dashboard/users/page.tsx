"use client";

import { useState, useEffect } from "react";
import AppLayout from "@/components/Layout";
import api from "@/lib/api";
import { Plus, Edit2, Trash2, X } from "lucide-react";
import styles from "./users.module.css";
import { useAuth } from "@/lib/AuthContext";
import { useRouter } from "next/navigation";

interface User {
  id: number;
  username: string;
  role: string;
  is_active: boolean;
  permissions?: string[];
  created_at: string;
}

const AVAILABLE_PERMISSIONS = [
  { id: "dashboard", label: "Xem tổng quan (Dashboard)" },
  { id: "search", label: "Tra cứu vật tư (Search)" },
  { id: "materials", label: "Quản lý danh mục (Materials)" },
  { id: "import", label: "Nhập dữ liệu Excel (Import)" },
];

export default function UsersPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  
  // Form state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("User");
  const [isActive, setIsActive] = useState(true);
  const [permissions, setPermissions] = useState<string[]>(["dashboard", "search"]);
  
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user?.role !== 'Admin') {
      router.push("/dashboard");
    } else if (user?.role === 'Admin') {
      fetchUsers();
    }
  }, [user, loading, router]);

  const fetchUsers = async () => {
    try {
      const res = await api.get("/users");
      setUsers(res.data);
    } catch (err) {
      console.error("Failed to fetch users", err);
    }
  };

  const openModal = (u?: User) => {
    if (u) {
      setEditingUser(u);
      setUsername(u.username);
      setPassword(""); // Don't show password
      setRole(u.role);
      setIsActive(u.is_active);
      
      let p = [];
      if (Array.isArray(u.permissions)) p = u.permissions;
      else if (typeof u.permissions === 'string') {
        try { p = JSON.parse(u.permissions); } catch (e) {}
      }
      setPermissions(p.length > 0 ? p : ["dashboard", "search"]);
    } else {
      setEditingUser(null);
      setUsername("");
      setPassword("");
      setRole("User");
      setIsActive(true);
      setPermissions(["dashboard", "search"]);
    }
    setError("");
    setIsModalOpen(true);
  };

  const handleTogglePermission = (id: string) => {
    setPermissions(prev => 
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      if (editingUser) {
        // Update
        const payload: any = { role, is_active: isActive };
        if (role === 'User') payload.permissions = permissions;
        if (password) payload.password = password; // Only send if changed
        
        await api.put(`/users/${editingUser.id}`, payload);
      } else {
        // Create
        if (!username || !password) {
          setError("Vui lòng nhập tên đăng nhập và mật khẩu");
          setSubmitting(false);
          return;
        }
        await api.post("/users", { 
          username, 
          password, 
          role,
          permissions: role === 'User' ? permissions : null 
        });
      }
      
      setIsModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      setError(err.response?.data?.detail || "Có lỗi xảy ra");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (user?.id === id) {
      alert("Bạn không thể xóa chính mình!");
      return;
    }
    
    if (confirm("Bạn có chắc chắn muốn xóa tài khoản này không?")) {
      try {
        await api.delete(`/users/${id}`);
        fetchUsers();
      } catch (err: any) {
        alert(err.response?.data?.detail || "Lỗi khi xóa");
      }
    }
  };

  if (loading || user?.role !== 'Admin') return null;

  return (
    <AppLayout title="Quản lý tài khoản">
      <div className={styles.container}>
        <div className={styles.header}>
          <h2 className={styles.title}>Danh sách tài khoản</h2>
          <button className={styles.addBtn} onClick={() => openModal()}>
            <Plus size={18} />
            Thêm tài khoản
          </button>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Tên đăng nhập</th>
                <th>Quyền hạn</th>
                <th>Trạng thái</th>
                <th>Phân quyền</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                let userPerms: string[] = [];
                if (Array.isArray(u.permissions)) userPerms = u.permissions;
                else if (typeof u.permissions === 'string') {
                  try { userPerms = JSON.parse(u.permissions); } catch(e){}
                }
                
                return (
                  <tr key={u.id}>
                    <td>{u.id}</td>
                    <td style={{ fontWeight: 500 }}>{u.username}</td>
                    <td>
                      <span className={`${styles.badge} ${u.role === 'Admin' ? styles.badgeAdmin : styles.badgeUser}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.badge} ${u.is_active ? styles.badgeActive : styles.badgeInactive}`}>
                        {u.is_active ? "Hoạt động" : "Đã khóa"}
                      </span>
                    </td>
                    <td>
                      {u.role === 'Admin' ? (
                        <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Tất cả quyền</span>
                      ) : (
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          {userPerms.map(p => (
                            <span key={p} className={styles.badge} style={{ backgroundColor: '#f1f5f9', color: '#475569' }}>
                              {p}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className={styles.actionBtns}>
                        <button className={styles.editBtn} onClick={() => openModal(u)} title="Sửa">
                          <Edit2 size={16} />
                        </button>
                        <button 
                          className={styles.deleteBtn} 
                          onClick={() => handleDelete(u.id)}
                          disabled={user?.id === u.id}
                          title="Xóa"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {editingUser ? "Chỉnh sửa tài khoản" : "Thêm tài khoản mới"}
              </h3>
              <button className={styles.closeBtn} onClick={() => setIsModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className={styles.modalBody}>
                {error && <div style={{ color: '#ef4444', fontSize: '0.875rem' }}>{error}</div>}
                
                <div className={styles.formGroup}>
                  <label>Tên đăng nhập</label>
                  <input 
                    type="text" 
                    className={styles.input} 
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={!!editingUser} 
                    placeholder="VD: nhanvien1"
                  />
                </div>
                
                <div className={styles.formGroup}>
                  <label>Mật khẩu {editingUser && "(Bỏ trống nếu không muốn đổi)"}</label>
                  <input 
                    type="password" 
                    className={styles.input} 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                  />
                </div>
                
                <div className={styles.formGroup}>
                  <label>Loại tài khoản</label>
                  <select 
                    className={styles.input}
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="User">User (Cấp quyền tùy chỉnh)</option>
                    <option value="Admin">Admin (Toàn quyền quản lý)</option>
                  </select>
                </div>
                
                {role === 'User' && (
                  <div className={styles.formGroup} style={{ marginTop: '0.5rem' }}>
                    <label style={{ marginBottom: '0.5rem', fontWeight: 600 }}>Phân quyền chi tiết (Menu):</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {AVAILABLE_PERMISSIONS.map(perm => (
                        <div key={perm.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input 
                            type="checkbox" 
                            id={`perm-${perm.id}`}
                            checked={permissions.includes(perm.id)}
                            onChange={() => handleTogglePermission(perm.id)}
                            style={{ cursor: 'pointer' }}
                          />
                          <label htmlFor={`perm-${perm.id}`} style={{ cursor: 'pointer', fontWeight: 400 }}>
                            {perm.label}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {editingUser && (
                  <div className={styles.formGroup} style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <input 
                      type="checkbox" 
                      id="isActive"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      disabled={user?.id === editingUser.id}
                      style={{ cursor: 'pointer' }}
                    />
                    <label htmlFor="isActive" style={{ cursor: 'pointer', fontWeight: 600 }}>Khóa / Mở khóa tài khoản</label>
                  </div>
                )}
              </div>
              
              <div className={styles.modalFooter}>
                <button type="button" className={styles.cancelBtn} onClick={() => setIsModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className={styles.saveBtn} disabled={submitting}>
                  {submitting ? "Đang lưu..." : "Lưu tài khoản"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
