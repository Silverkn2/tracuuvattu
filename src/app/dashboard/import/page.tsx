"use client";

import { useState } from "react";
import AppLayout from "@/components/Layout";
import api from "@/lib/api";
import styles from "./import.module.css";
import { UploadCloud, FileSpreadsheet, CheckCircle, AlertTriangle, ArrowRight } from "lucide-react";

type Step = 1 | 2 | 3 | 4;

export default function ImportPage() {
  const [step, setStep] = useState<Step>(1);
  const [file, setFile] = useState<File | null>(null);
  const [uploadInfo, setUploadInfo] = useState<any>(null);
  
  const [selectedSheet, setSelectedSheet] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({
    ma_vat_tu: "",
    ten_vat_tu: "",
    thong_so: "",
    don_vi_tinh: "",
    so_luong: "",
    hang_san_xuat: "",
    vi_tri_kho: ""
  });
  
  const [importMode, setImportMode] = useState<"append" | "upsert" | "replace">("append");
  const [importResult, setImportResult] = useState<any>(null);
  
  const [validationResult, setValidationResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const systemFields = [
    { key: "ma_vat_tu", label: "Mã Vật tư (*)" },
    { key: "ten_vat_tu", label: "Tên Vật tư (*)" },
    { key: "thong_so", label: "Thông số kỹ thuật" },
    { key: "don_vi_tinh", label: "Đơn vị tính" },
    { key: "so_luong", label: "Số lượng" },
    { key: "hang_san_xuat", label: "Hãng sản xuất" },
    { key: "vi_tri_kho", label: "Vị trí kho" },
  ];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError("");
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await api.post("/import/preview", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setUploadInfo(res.data);
      setSelectedSheet(res.data.sheets[0]);
      
      // Auto mapping heuristics
      const newMapping = { ...mapping };
      const headers = res.data.default_headers.map((h: string) => h.toLowerCase());
      
      systemFields.forEach(sf => {
        const hIndex = headers.findIndex((h: string) => h.includes(sf.label.toLowerCase().replace(" (*)", "")) || h.includes(sf.key.replace("_", " ")));
        if (hIndex !== -1) {
          newMapping[sf.key] = res.data.default_headers[hIndex];
        }
      });
      setMapping(newMapping);
      setStep(2);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Upload lỗi");
    } finally {
      setLoading(false);
    }
  };

  const handleValidate = async () => {
    setLoading(true);
    setError("");
    const formData = new FormData();
    formData.append("file_id", uploadInfo.file_id);
    formData.append("filename", uploadInfo.filename);
    formData.append("sheet_name", selectedSheet);
    formData.append("mapping", JSON.stringify(mapping));

    try {
      const res = await api.post("/import/validate", formData);
      setValidationResult(res.data);
      setStep(3);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Validate lỗi");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    setLoading(true);
    setError("");
    const formData = new FormData();
    formData.append("file_id", uploadInfo.file_id);
    formData.append("filename", uploadInfo.filename);
    formData.append("sheet_name", selectedSheet);
    formData.append("mapping", JSON.stringify(mapping));
    formData.append("import_mode", importMode);

    try {
      const res = await api.post("/import/confirm", formData);
      setImportResult(res.data);
      setStep(4);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Import lỗi");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout title="Nhập dữ liệu Excel">
      <div className={styles.container}>
        {/* Steps indicator */}
        <div className={styles.stepsIndicator}>
          <div className={`${styles.step} ${step >= 1 ? styles.active : ""}`}>1. Chọn file</div>
          <ArrowRight className={styles.stepIcon} size={16} />
          <div className={`${styles.step} ${step >= 2 ? styles.active : ""}`}>2. Ánh xạ cột</div>
          <ArrowRight className={styles.stepIcon} size={16} />
          <div className={`${styles.step} ${step >= 3 ? styles.active : ""}`}>3. Kiểm tra</div>
          <ArrowRight className={styles.stepIcon} size={16} />
          <div className={`${styles.step} ${step === 4 ? styles.active : ""}`}>4. Hoàn thành</div>
        </div>

        {error && <div className={styles.errorAlert}>{error}</div>}

        {/* Step 1: Upload */}
        {step === 1 && (
          <div className={styles.uploadArea}>
            <UploadCloud size={64} className={styles.uploadIcon} />
            <h3>Tải lên file Excel danh mục vật tư</h3>
            <p>Hỗ trợ định dạng .xlsx, .xls</p>
            <input type="file" accept=".xlsx, .xls" onChange={handleFileChange} className={styles.fileInput} id="fileInput" />
            <label htmlFor="fileInput" className={styles.fileLabel}>Chọn file từ máy tính</label>
            {file && <div className={styles.selectedFile}>Đã chọn: {file.name}</div>}
            
            <button 
              className={styles.btnPrimary} 
              onClick={handleUpload} 
              disabled={!file || loading}
              style={{ marginTop: "1.5rem" }}
            >
              {loading ? "Đang xử lý..." : "Tiếp tục"}
            </button>
          </div>
        )}

        {/* Step 2: Mapping */}
        {step === 2 && uploadInfo && (
          <div className={styles.mappingArea}>
            <h3>Cấu hình ánh xạ dữ liệu</h3>
            <div className={styles.formGroup}>
              <label>Chọn Sheet dữ liệu:</label>
              <select value={selectedSheet} onChange={(e) => setSelectedSheet(e.target.value)} className={styles.select}>
                {uploadInfo.sheets.map((s: string) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            <div className={styles.mappingTable}>
              <div className={styles.mappingRow + " " + styles.mappingHeader}>
                <div>Trường dữ liệu hệ thống</div>
                <div>Cột tương ứng trong Excel</div>
              </div>
              {systemFields.map(sf => (
                <div key={sf.key} className={styles.mappingRow}>
                  <div className={styles.sysField}>{sf.label}</div>
                  <div>
                    <select 
                      value={mapping[sf.key]} 
                      onChange={(e) => setMapping({...mapping, [sf.key]: e.target.value})}
                      className={styles.select}
                    >
                      <option value="">-- Không nhập --</option>
                      {uploadInfo.default_headers.map((h: string) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.actions}>
              <button className={styles.btnSecondary} onClick={() => setStep(1)}>Quay lại</button>
              <button
                className={styles.btnPrimary}
                onClick={handleValidate}
                disabled={loading || !mapping.ma_vat_tu || !mapping.ten_vat_tu}
                title={!mapping.ma_vat_tu || !mapping.ten_vat_tu ? "Cần ánh xạ Mã vật tư và Tên vật tư" : undefined}
              >
                {loading ? "Đang kiểm tra..." : "Kiểm tra dữ liệu"}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Validate */}
        {step === 3 && validationResult && (
          <div className={styles.validateArea}>
            <h3>Kết quả kiểm tra dữ liệu</h3>
            
            <div className={styles.summaryStats}>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Tổng số dòng</span>
                <span className={styles.statValue}>{validationResult.total_rows}</span>
              </div>
              <div className={styles.statBox + " " + styles.statSuccess}>
                <span className={styles.statLabel}>Hợp lệ</span>
                <span className={styles.statValue}>{validationResult.valid_count}</span>
              </div>
              <div className={styles.statBox + " " + styles.statError}>
                <span className={styles.statLabel}>Có lỗi</span>
                <span className={styles.statValue}>{validationResult.error_count}</span>
              </div>
            </div>

            {validationResult.error_count > 0 && (
              <div className={styles.errorsList}>
                <h4 style={{ color: '#e11d48', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertTriangle size={18}/> Danh sách lỗi (hiển thị tối đa 50 dòng)
                </h4>
                <ul>
                  {validationResult.errors.map((err: any, idx: number) => (
                    <li key={idx}>
                      <strong>Dòng {err.row_index}:</strong> {err.errors.join(", ")}
                    </li>
                  ))}
                </ul>
                <p style={{ color: '#64748b', fontSize: '0.875rem' }}>* Các dòng có lỗi sẽ bị bỏ qua khi nhập chính thức.</p>
              </div>
            )}

            <div className={styles.importModeSection}>
              <h4>Chế độ nhập dữ liệu</h4>
              <div className={styles.radioGroup}>
                {([
                  {
                    key: "append",
                    title: "Chỉ thêm mã mới",
                    desc: "Thêm các mã chưa có. Mã đã có trong hệ thống được giữ nguyên (bỏ qua dòng trong file).",
                  },
                  {
                    key: "upsert",
                    title: "Thêm mới và cập nhật",
                    desc: "Thêm mã chưa có, cập nhật mã đã có theo file. Ô trống trong file giữ nguyên giá trị cũ. Vật tư không có trong file không bị đụng tới.",
                  },
                  {
                    key: "replace",
                    title: "Đồng bộ toàn bộ theo file",
                    desc: "Như \"Thêm mới và cập nhật\", đồng thời XÓA MỀM các vật tư đang có nhưng không có trong file (có thể khôi phục, ảnh được giữ). Chỉ cho phép khi file không còn dòng lỗi.",
                  },
                ] as const).map((m) => {
                  const plan = validationResult.plans?.[m.key];
                  const danger = m.key === "replace";
                  const blocked = danger && validationResult.error_count > 0;
                  return (
                    <label
                      key={m.key}
                      className={`${styles.radioLabel} ${danger && importMode === "replace" ? styles.radioLabelDanger : ""}`}
                      style={blocked ? { opacity: 0.55 } : undefined}
                    >
                      <input
                        type="radio"
                        name="importMode"
                        value={m.key}
                        checked={importMode === m.key}
                        disabled={blocked}
                        onChange={() => setImportMode(m.key)}
                      />
                      <div>
                        <strong style={{ color: danger && importMode === "replace" ? "#dc2626" : "inherit" }}>{m.title}</strong>
                        <p>{m.desc}</p>
                        {plan && (
                          <p style={{ fontSize: "0.85rem", color: "#334155" }}>
                            Dự kiến: thêm <b>{plan.toInsert}</b>
                            {m.key !== "append" && <> · cập nhật <b>{plan.toUpdate}</b></>}
                            {plan.toRestore > 0 && <> · khôi phục <b>{plan.toRestore}</b></>}
                            {m.key === "append" && <> · bỏ qua (đã có) <b>{plan.toSkip}</b></>}
                            {m.key === "replace" && <> · <span style={{ color: "#dc2626" }}>xóa mềm <b>{plan.toDelete}</b></span></>}
                          </p>
                        )}
                        {blocked && <p style={{ color: "#dc2626", fontSize: "0.85rem" }}>File còn dòng lỗi — sửa file trước khi đồng bộ toàn bộ.</p>}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className={styles.actions}>
              <button className={styles.btnSecondary} onClick={() => setStep(2)}>Quay lại ánh xạ</button>
              <button
                className={styles.btnPrimary}
                onClick={() => {
                  const plan = validationResult.plans?.[importMode];
                  if (importMode === "replace" && plan?.toDelete > 0 &&
                      !window.confirm(`Sẽ xóa mềm ${plan.toDelete} vật tư không có trong file. Tiếp tục?`)) return;
                  handleConfirm();
                }}
                disabled={loading || validationResult.valid_count === 0 || (importMode === "replace" && validationResult.error_count > 0)}
              >
                {loading ? "Đang nhập..." : "Xác nhận nhập dữ liệu"}
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Success */}
        {step === 4 && (
          <div className={styles.successArea}>
            <CheckCircle size={64} className={styles.successIcon} />
            <h3>Nhập dữ liệu thành công!</h3>
            <p>Dữ liệu đã được lưu vào hệ thống và có thể tra cứu ngay lập tức.</p>
            {importResult && (
              <p style={{ color: "#334155" }}>
                Thêm mới <b>{importResult.inserted}</b> · Cập nhật <b>{importResult.updated}</b> · Khôi phục <b>{importResult.restored}</b>
                {" "}· Bỏ qua <b>{importResult.skipped}</b> · Xóa mềm <b>{importResult.deleted}</b>
                {importResult.error_rows > 0 && <> · Dòng lỗi bị bỏ <b>{importResult.error_rows}</b></>}
              </p>
            )}
            
            <button className={styles.btnPrimary} onClick={() => window.location.href = '/dashboard/materials'} style={{ marginTop: "2rem" }}>
              Xem danh mục vật tư
            </button>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
