"use client";

import { useState, useEffect } from "react";
import AppLayout from "@/components/Layout";
import api from "@/lib/api";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell 
} from "recharts";
import { Package, Database, Layers, Factory } from "lucide-react";
import styles from "./dashboard.module.css";

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8b5cf6', '#ec4899', '#14b8a6', '#f59e0b', '#6366f1', '#10b981'];

export default function Dashboard() {
  const [summary, setSummary] = useState({
    total_materials: 0,
    total_quantity: 0,
    total_groups: 0,
    total_manufacturers: 0
  });
  
  const [groupStats, setGroupStats] = useState([]);
  const [manufacturerStats, setManufacturerStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [noAccess, setNoAccess] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [sumRes, groupRes, manuRes] = await Promise.all([
          api.get("/stats/summary"),
          api.get("/stats/by-group"),
          api.get("/stats/by-manufacturer")
        ]);
        
        setSummary(sumRes.data);
        setGroupStats(groupRes.data);
        setManufacturerStats(manuRes.data);
      } catch (err) {
        if ((err as { response?: { status?: number } })?.response?.status === 403) setNoAccess(true);
        else console.error("Lỗi khi tải dữ liệu thống kê:", err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchStats();
  }, []);

  if (loading) {
    return (
      <AppLayout title="Tổng quan">
        <div style={{ padding: "2rem", textAlign: "center" }}>Đang tải dữ liệu tổng quan...</div>
      </AppLayout>
    );
  }

  if (noAccess) {
    return (
      <AppLayout title="Tổng quan">
        <div style={{ padding: "2rem", textAlign: "center", color: "#475569" }}>
          Tài khoản của bạn chưa được cấp quyền xem tổng quan.<br />
          Hãy dùng mục <a href="/dashboard/search" style={{ color: "#2563eb" }}>Tra cứu vật tư</a> ở menu bên trái.
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Tổng quan Kho Vật Tư">
      <div className={styles.dashboardContainer}>
        {/* KPI Cards */}
        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: "#eff6ff", color: "#3b82f6" }}>
              <Package size={24} />
            </div>
            <div className={styles.kpiInfo}>
              <div className={styles.kpiLabel}>Tổng số mã vật tư</div>
              <div className={styles.kpiValue}>{summary.total_materials.toLocaleString()}</div>
            </div>
          </div>
          
          <div className={styles.kpiCard}>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: "#f0fdf4", color: "#10b981" }}>
              <Database size={24} />
            </div>
            <div className={styles.kpiInfo}>
              <div className={styles.kpiLabel}>Tổng số lượng hàng</div>
              <div className={styles.kpiValue}>{summary.total_quantity.toLocaleString()}</div>
            </div>
          </div>
          
          <div className={styles.kpiCard}>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: "#fefce8", color: "#eab308" }}>
              <Layers size={24} />
            </div>
            <div className={styles.kpiInfo}>
              <div className={styles.kpiLabel}>Số lượng nhóm vật tư</div>
              <div className={styles.kpiValue}>{summary.total_groups.toLocaleString()}</div>
            </div>
          </div>
          
          <div className={styles.kpiCard}>
            <div className={styles.kpiIconWrapper} style={{ backgroundColor: "#fdf2f8", color: "#ec4899" }}>
              <Factory size={24} />
            </div>
            <div className={styles.kpiInfo}>
              <div className={styles.kpiLabel}>Số lượng Hãng SX</div>
              <div className={styles.kpiValue}>{summary.total_manufacturers.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className={styles.chartsGrid}>
          <div className={styles.chartCard}>
            <h3 className={styles.chartTitle}>Cơ cấu Vật tư theo Nhóm (Top 10)</h3>
            <div className={styles.chartWrapper}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={groupStats}
                  margin={{ top: 20, right: 30, left: 0, bottom: 50 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis 
                    dataKey="name" 
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    angle={-45}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                  />
                  <Bar dataKey="value" name="Số lượng mã" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                    {groupStats.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={styles.chartCard}>
            <h3 className={styles.chartTitle}>Tỷ trọng theo Hãng Sản Xuất (Top 5)</h3>
            <div className={styles.chartWrapper}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={manufacturerStats}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={120}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                  >
                    {manufacturerStats.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                  />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
