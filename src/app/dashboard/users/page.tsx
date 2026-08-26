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
  created_at: string;
}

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
    } else {
      setEditingUser(null);
      setUsername("");
      setPassword("");
      setRole("User");
      setIsActive(true);
    }
    setError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      if (editingUser) {
        // Update
        const payload: any = { role, is_active: isActive };
        if (password) payload.password = password; // Only send if changed
        
        await api.put(`/users/${editingUser.id}`, payload);
      } else {
        // Create
        if (!username || !password) {
          setError("Vui lòng nhập tên đăng nhập và mật khẩu");
          setSubmitting(false);
          return;
        }
        await api.post("/users", { username, password, role });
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
                <th>Ngày tạo</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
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
                  <td>{new Date(u.created_at).toLocaleDateString('vi-VN')}</td>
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
              ))}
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
                    disabled={!!editingUser} // Không cho đổi username khi sửa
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
                  <label>Quyền hạn</label>
                  <select 
                    className={styles.input}
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="User">User (Chỉ xem và tra cứu)</option>
                    <option value="Admin">Admin (Toàn quyền quản lý)</option>
                  </select>
                </div>

                {editingUser && (
                  <div className={styles.formGroup} style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
                    <input 
                      type="checkbox" 
                      id="isActive"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      disabled={user?.id === editingUser.id}
                    />
                    <label htmlFor="isActive" style={{ cursor: 'pointer' }}>Tài khoản đang hoạt động (Mở khóa)</label>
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
