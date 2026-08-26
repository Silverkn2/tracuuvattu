"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/AuthContext";
import styles from "./layout.module.css";
import { LayoutDashboard, Search, Package, UploadCloud, LogOut, Zap, Users } from "lucide-react";

export default function AppLayout({ children, title = "Bảng điều khiển" }: { children: React.ReactNode, title?: string }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  // Đóng menu trên mobile mỗi khi chuyển trang
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (loading || !user) {
    return <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>Đang tải...</div>;
  }

  const navItems = [
    { id: "search", name: "Tra cứu vật tư", path: "/dashboard/search", icon: <Search size={20} />, roles: ["Admin", "User"] },
    { id: "materials", name: "Danh mục vật tư", path: "/dashboard/materials", icon: <Package size={20} />, roles: ["Admin", "User"] },
    { id: "import", name: "Nhập dữ liệu Excel", path: "/dashboard/import", icon: <UploadCloud size={20} />, roles: ["Admin", "User"] },
    { id: "dashboard", name: "Tổng quan", path: "/dashboard", icon: <LayoutDashboard size={20} />, roles: ["Admin", "User"] },
    { id: "users", name: "Quản lý tài khoản", path: "/dashboard/users", icon: <Users size={20} />, roles: ["Admin"] },
  ];

  return (
    <div className={styles.container}>
      {/* Nền xám mờ trên mobile khi mở menu */}
      {sidebarOpen && (
        <div 
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 5
          }}
          className={styles.mobileOverlay}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`${styles.sidebar} ${sidebarOpen ? styles.open : ""}`}>
        <div className={styles.logoArea}>
          <Zap size={24} fill="#fbbf24" color="#fbbf24" />
          <span>Tuyên Quang Hydro</span>
        </div>
        <nav className={styles.nav}>
          {navItems.map((item) => {
            if (!item.roles.includes(user.role)) return null;
            
            if (user.role === 'User' && item.id) {
              let perms: string[] = [];
              if (Array.isArray(user.permissions)) perms = user.permissions;
              else if (typeof user.permissions === 'string') {
                try { perms = JSON.parse(user.permissions); } catch(e){}
              }
              if (!perms.includes(item.id)) return null;
            }
            const isActive = pathname === item.path;
            return (
              <Link 
                key={item.path} 
                href={item.path} 
                className={`${styles.navItem} ${isActive ? styles.active : ""}`}
              >
                {item.icon}
                {item.name}
              </Link>
            );
          })}
        </nav>
      </aside>
      
      <main className={styles.main}>
        <header className={styles.header}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <button 
              className={styles.mobileMenuBtn} 
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
            <div className={styles.headerTitle}>{title}</div>
          </div>
          <div className={styles.userInfo}>
            <span className={styles.userRole}>{user.role}</span>
            <span className={styles.userName} style={{ fontWeight: 500, color: "#475569" }}>{user.username}</span>
            <button className={styles.logoutBtn} onClick={logout}>
              <LogOut size={18} />
              <span className={styles.logoutText}>Thoát</span>
            </button>
          </div>
        </header>
        <div className={styles.content}>
          {children}
        </div>
      </main>
    </div>
  );
}
