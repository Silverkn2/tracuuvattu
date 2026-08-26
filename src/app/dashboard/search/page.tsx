"use client";

import { useState, useEffect } from "react";
import AppLayout from "@/components/Layout";
import MaterialModal from "@/components/MaterialModal";
import AdvancedFilter, { FilterRule } from "@/components/AdvancedFilter";
import BarcodeScanner from "@/components/BarcodeScanner";
import api from "@/lib/api";
import { Search as SearchIcon, Camera } from "lucide-react";
import styles from "./search.module.css";

interface Material {
  id: number;
  ma_vat_tu: string;
  ten_vat_tu: string;
  thong_so: string;
  don_vi_tinh: string;
  so_luong: number;
  hang_san_xuat: string;
  vi_tri_kho: string;
}

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  
  const [advancedFilters, setAdvancedFilters] = useState<FilterRule[]>([]);

  const handleSearch = async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault();
    const searchQuery = customQuery !== undefined ? customQuery : query;
    if (!searchQuery.trim() && advancedFilters.length === 0) return;
    
    setLoading(true);
    setSearched(true);
    try {
      let url = `/materials/?q=${encodeURIComponent(searchQuery)}&page=1&size=50`;
      if (advancedFilters.length > 0) {
        url += `&advanced_filters=${encodeURIComponent(JSON.stringify(advancedFilters))}`;
      }
      
      const res = await api.get(url);
      setMaterials(res.data.items);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout title="Tra cứu vật tư">
      <div className={styles.searchContainer}>
        <form onSubmit={handleSearch} className={styles.searchBox}>
          <div className={styles.searchMain}>
            <SearchIcon className={styles.searchIcon} />
            <input 
              type="text" 
              placeholder="Tìm kiếm bằng tên, mã, thông số..." 
              className={styles.searchInput}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button 
              type="button" 
              className={styles.scanBtn}
              onClick={() => setIsScanning(true)}
              title="Quét mã QR/Barcode"
            >
              <Camera size={20} />
            </button>
          </div>
          <div className={styles.filtersArea}>
            <button type="submit" className={styles.searchBtn} disabled={loading}>
              {loading ? "Đang tìm..." : "Tìm kiếm"}
            </button>
          </div>
        </form>

        {isScanning && (
          <BarcodeScanner 
            onScan={(text) => {
              setQuery(text);
              setIsScanning(false);
              handleSearch(undefined, text);
            }} 
            onClose={() => setIsScanning(false)} 
          />
        )}

        <AdvancedFilter 
          onApply={(filters) => {
            setAdvancedFilters(filters);
            // Kích hoạt tìm kiếm ngay khi apply filter nếu đã có từ khóa
            // hoặc nếu có điều kiện filter
            setTimeout(() => {
              const btn = document.querySelector(`.${styles.searchBtn}`) as HTMLButtonElement;
              if (btn) btn.click();
            }, 100);
          }} 
        />

        {searched && (
          <div className={styles.resultsArea}>
            <div className={styles.resultsHeader}>
              Đã tìm thấy <strong>{materials.length}</strong> kết quả phù hợp.
            </div>
            
            {materials.length > 0 ? (
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Mã VT</th>
                      <th>Tên vật tư, thiết bị</th>
                      <th>Thông số kỹ thuật</th>
                      <th>ĐVT</th>
                      <th>SL</th>
                      <th>Hãng</th>
                      <th>Vị trí</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materials.map((m) => (
                      <tr 
                        key={m.id} 
                        onClick={() => setSelectedMaterial(m)}
                        style={{ cursor: "pointer" }}
                      >
                        <td><span className={styles.badge}>{m.ma_vat_tu || "N/A"}</span></td>
                        <td className={styles.primaryText}>{m.ten_vat_tu}</td>
                        <td className={styles.secondaryText}>{m.thong_so ? m.thong_so : "-"}</td>
                        <td>{m.don_vi_tinh}</td>
                        <td style={{ textAlign: "center", fontWeight: 500 }}>{m.so_luong}</td>
                        <td>{m.hang_san_xuat}</td>
                        <td>{m.vi_tri_kho}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={styles.noData}>Không tìm thấy vật tư nào phù hợp với từ khóa của bạn.</div>
            )}
          </div>
        )}
      </div>
      
      {/* Detail Modal */}
      <MaterialModal 
        material={selectedMaterial} 
        onClose={() => setSelectedMaterial(null)} 
      />
    </AppLayout>
  );
}
