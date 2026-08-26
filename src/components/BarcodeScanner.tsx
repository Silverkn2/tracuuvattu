"use client";

import { useEffect, useRef, useState } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { X } from "lucide-react";

interface BarcodeScannerProps {
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      "reader",
      {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1,
      },
      false
    );
    scannerRef.current = scanner;
    scanner.render(
      (decodedText) => {
        scanner.clear().catch(console.error);
        onScan(decodedText);
      },
      (err) => {}
    );
    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(console.error);
      }
    };
  }, [onScan]);

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 9999, padding: '1rem'
    }}>
      <div style={{
        backgroundColor: 'white', borderRadius: '0.5rem',
        overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
        width: '100%', maxWidth: '400px'
      }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '1rem', borderBottom: '1px solid #e5e7eb'
        }}>
          <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>Quét mã QR/Barcode</h3>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            padding: '0.25rem', borderRadius: '50%'
          }}>
            <X size={24} color="#374151" />
          </button>
        </div>
        <div style={{ padding: '1rem' }}>
          {error && <p style={{ color: '#ef4444', marginBottom: '0.5rem', fontSize: '0.875rem' }}>{error}</p>}
          <div id="reader" style={{ width: '100%' }}></div>
          <p style={{ fontSize: '0.875rem', color: '#6b7280', textAlign: 'center', marginTop: '1rem' }}>
            Đưa mã vạch hoặc mã QR vào trong khung hình.
          </p>
        </div>
      </div>
    </div>
  );
}
