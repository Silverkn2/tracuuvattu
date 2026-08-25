"use client";

import React, { useState } from "react";
import { Plus, Trash2, Filter } from "lucide-react";

export interface FilterRule {
  column: string;
  operator: string;
  value: string;
}

interface AdvancedFilterProps {
  onApply: (filters: FilterRule[]) => void;
}

const COLUMNS = [
  { key: "ma_vat_tu", label: "Mã vật tư", type: "text" },
  { key: "ten_vat_tu", label: "Tên vật tư", type: "text" },
  { key: "thong_so", label: "Thông số kỹ thuật", type: "text" },
  { key: "nhom_vat_tu", label: "Nhóm vật tư", type: "text" },
  { key: "hang_san_xuat", label: "Hãng sản xuất", type: "text" },
  { key: "don_vi_tinh", label: "Đơn vị tính", type: "text" },
  { key: "so_luong", label: "Số lượng", type: "number" },
  { key: "vi_tri_kho", label: "Vị trí kho", type: "text" },
];

const TEXT_OPERATORS = [
  { key: "contains", label: "Chứa từ khóa" },
  { key: "equals", label: "Chính xác bằng" },
  { key: "starts_with", label: "Bắt đầu bằng" },
  { key: "!=", label: "Khác" }
];

const NUMBER_OPERATORS = [
  { key: "=", label: "Bằng" },
  { key: ">", label: "Lớn hơn" },
  { key: "<", label: "Nhỏ hơn" },
  { key: ">=", label: "Lớn hơn hoặc bằng" },
  { key: "<=", label: "Nhỏ hơn hoặc bằng" },
];

export default function AdvancedFilter({ onApply }: AdvancedFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [rules, setRules] = useState<FilterRule[]>([]);

  const addRule = () => {
    setRules([...rules, { column: "ten_vat_tu", operator: "contains", value: "" }]);
  };

  const removeRule = (index: number) => {
    const newRules = rules.filter((_, i) => i !== index);
    setRules(newRules);
  };

  const updateRule = (index: number, field: keyof FilterRule, value: string) => {
    const newRules = [...rules];
    newRules[index][field] = value;
    
    // Nếu đổi cột sang loại khác, reset operator cho phù hợp
    if (field === "column") {
      const colDef = COLUMNS.find(c => c.key === value);
      if (colDef?.type === "number") {
        newRules[index].operator = "=";
      } else {
        newRules[index].operator = "contains";
      }
      newRules[index].value = "";
    }
    
    setRules(newRules);
  };

  const handleApply = () => {
    // Chỉ lấy các rule có nhập giá trị
    const validRules = rules.filter(r => r.value.trim() !== "");
    onApply(validRules);
  };
  
  const handleClear = () => {
    setRules([]);
    onApply([]);
  };

  return (
    <div style={{ marginBottom: "1rem" }}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: "flex", alignItems: "center", gap: "0.5rem",
          padding: "0.5rem 1rem",
          backgroundColor: isOpen ? "#eff6ff" : "white",
          color: isOpen ? "#2563eb" : "#475569",
          border: `1px solid ${isOpen ? "#bfdbfe" : "#cbd5e1"}`,
          borderRadius: "0.375rem",
          fontWeight: 500,
          cursor: "pointer",
          transition: "all 0.2s"
        }}
      >
        <Filter size={16} /> 
        Bộ lọc nâng cao {rules.length > 0 && `(${rules.filter(r => r.value).length})`}
      </button>

      {isOpen && (
        <div style={{
          marginTop: "0.5rem",
          padding: "1.5rem",
          backgroundColor: "#f8fafc",
          border: "1px solid #e2e8f0",
          borderRadius: "0.5rem",
          boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05)"
        }}>
          <h4 style={{ margin: "0 0 1rem 0", color: "#1e293b" }}>Thiết lập điều kiện lọc</h4>
          
          {rules.length === 0 ? (
            <div style={{ color: "#64748b", fontSize: "0.875rem", marginBottom: "1rem", fontStyle: "italic" }}>
              Chưa có điều kiện lọc nào được thêm. Bấm "Thêm điều kiện" để bắt đầu.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "1.5rem" }}>
              {rules.map((rule, index) => {
                const colType = COLUMNS.find(c => c.key === rule.column)?.type || "text";
                const operators = colType === "number" ? NUMBER_OPERATORS : TEXT_OPERATORS;
                
                return (
                  <div key={index} style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                    <select 
                      value={rule.column} 
                      onChange={e => updateRule(index, "column", e.target.value)}
                      style={selectStyle}
                    >
                      {COLUMNS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </select>
                    
                    <select 
                      value={rule.operator} 
                      onChange={e => updateRule(index, "operator", e.target.value)}
                      style={selectStyle}
                    >
                      {operators.map(op => <option key={op.key} value={op.key}>{op.label}</option>)}
                    </select>
                    
                    <input 
                      type={colType === "number" ? "number" : "text"}
                      value={rule.value}
                      onChange={e => updateRule(index, "value", e.target.value)}
                      placeholder="Nhập giá trị..."
                      style={inputStyle}
                    />
                    
                    <button 
                      onClick={() => removeRule(index)}
                      style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", padding: "0.5rem" }}
                      title="Xóa điều kiện này"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <button 
              onClick={addRule}
              style={{
                display: "flex", alignItems: "center", gap: "0.25rem",
                background: "none", border: "none", color: "#2563eb", fontWeight: 500, cursor: "pointer"
              }}
            >
              <Plus size={16} /> Thêm điều kiện
            </button>
            
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {rules.length > 0 && (
                <button onClick={handleClear} style={{ ...btnStyle, backgroundColor: "#f1f5f9", color: "#475569" }}>
                  Xóa bộ lọc
                </button>
              )}
              <button onClick={handleApply} style={{ ...btnStyle, backgroundColor: "#2563eb", color: "white" }}>
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const selectStyle = {
  padding: "0.5rem",
  border: "1px solid #cbd5e1",
  borderRadius: "0.375rem",
  outline: "none",
  minWidth: "150px"
};

const inputStyle = {
  padding: "0.5rem",
  border: "1px solid #cbd5e1",
  borderRadius: "0.375rem",
  outline: "none",
  flex: 1,
  minWidth: "200px"
};

const btnStyle = {
  padding: "0.5rem 1rem",
  border: "none",
  borderRadius: "0.375rem",
  fontWeight: 500,
  cursor: "pointer"
};
