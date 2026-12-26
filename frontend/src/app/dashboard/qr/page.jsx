"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  QrCode,
  Download,
  Copy,
  ExternalLink,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertCircle,
  FileCode,
  FileImage,
} from "lucide-react";
import { DashboardHeader } from "../../../components/layout/DashboardHeader";
import { Card } from "../../../components/ui/Card";
import { Button } from "../../../components/ui/Button";
import { CopyButton } from "../../../components/common/CopyButton";
import { urlApi } from "../../../lib/api";

function QrStudioContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";

  const [links, setLinks] = useState([]);
  const [selectedCode, setSelectedCode] = useState(initialCode);
  const [format, setFormat] = useState("png");
  const [size, setSize] = useState(350);

  const [qrBlobUrl, setQrBlobUrl] = useState(null);
  const [svgText, setSvgText] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Load links for selector
  useEffect(() => {
    urlApi
      .listUrls()
      .then((res) => {
        if (res?.data && res.data.length > 0) {
          setLinks(res.data);
          if (!selectedCode) {
            setSelectedCode(res.data[0].shortCode);
          }
        }
      })
      .catch(() => {});
  }, []);

  // Fetch QR code image from backend
  const fetchQr = async () => {
    if (!selectedCode) return;
    setLoading(true);
    setError(null);

    try {
      const blob = await urlApi.getQrCodeBlob(selectedCode, format, size);

      if (format === "svg") {
        const text = await blob.text();
        setSvgText(text);
        setQrBlobUrl(null);
      } else {
        const objectUrl = URL.createObjectURL(blob);
        setQrBlobUrl(objectUrl);
        setSvgText(null);
      }
    } catch (err) {
      setError(
        err.message ||
          "Could not generate QR code. Verify link exists and account is authorized."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQr();
    return () => {
      if (qrBlobUrl) URL.revokeObjectURL(qrBlobUrl);
    };
  }, [selectedCode, format, size]);

  const handleDownload = () => {
    // Notify activity tracking (fire-and-forget)
    if (selectedCode) {
      urlApi.recordQrDownload(selectedCode, format).catch(() => {});
    }

    if (format === "svg" && svgText) {
      const blob = new Blob([svgText], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `shortlink-${selectedCode}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    } else if (qrBlobUrl) {
      const a = document.createElement("a");
      a.href = qrBlobUrl;
      a.download = `shortlink-${selectedCode}.png`;
      a.click();
    }
  };

  const selectedLinkObj = links.find((l) => l.shortCode === selectedCode);
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
  const shortUrl = `${baseUrl}/${selectedCode}`;
  const qrEncodedUrl = `${baseUrl}/${selectedCode}?via=qr`;

  return (
    <div className="max-w-4xl mx-auto">
      <DashboardHeader
        title="QR Code Studio"
        subtitle="Generate vector SVG and raster PNG QR codes powered by our backend LRU cache."
      />

      {links.length === 0 ? (
        <Card className="text-center py-16 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
          <QrCode className="w-12 h-12 text-[#8697C4] dark:text-gray-400 mx-auto mb-4" />
          <h3 className="text-base font-bold text-[#1A1D2E] dark:text-white mb-1">
            No Links Available for QR Generation
          </h3>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 max-w-sm mx-auto mb-6">
            You must create a shortened link before generating a QR code.
          </p>
          <Link href="/dashboard/links/create">
            <Button variant="primary" size="md">
              Create a Link
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Controls Column */}
          <div className="md:col-span-6 flex flex-col gap-6">
            <Card className="p-6 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
              <h3 className="text-sm font-bold text-[#1A1D2E] dark:text-white uppercase tracking-wider mb-4 pb-2 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
                Configuration
              </h3>

              {/* Link Picker */}
              <div className="flex flex-col gap-1.5 mb-5">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA]">
                  Select Link
                </label>
                <select
                  value={selectedCode}
                  onChange={(e) => setSelectedCode(e.target.value)}
                  className="w-full bg-white dark:bg-[#2A2D3E] border border-[#ADBBDA]/70 dark:border-[#3A3D4E] rounded-xl px-3 py-2.5 text-xs text-[#1A1D2E] dark:text-white font-medium outline-none focus:border-[#7091E6]"
                >
                  {links.map((l) => (
                    <option key={l.shortCode} value={l.shortCode}>
                      /{l.shortCode} — {l.originalUrl.slice(0, 40)}...
                    </option>
                  ))}
                </select>
              </div>

              {/* Format Toggle */}
              <div className="flex flex-col gap-1.5 mb-5">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA]">
                  Image Format
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormat("png")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all ${
                      format === "png"
                        ? "bg-[#3D52A0] text-white border-[#3D52A0] shadow-sm"
                        : "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#ADBBDA] border-[#ADBBDA]/60 dark:border-[#3A3D4E] hover:bg-[#EDE8F5]/60 dark:hover:bg-[#2A2D3E]"
                    }`}
                  >
                    <FileImage className="w-4 h-4" />
                    <span>PNG (Raster)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormat("svg")}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all ${
                      format === "svg"
                        ? "bg-[#3D52A0] text-white border-[#3D52A0] shadow-sm"
                        : "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#ADBBDA] border-[#ADBBDA]/60 dark:border-[#3A3D4E] hover:bg-[#EDE8F5]/60 dark:hover:bg-[#2A2D3E]"
                    }`}
                  >
                    <FileCode className="w-4 h-4" />
                    <span>SVG (Vector)</span>
                  </button>
                </div>
              </div>

              {/* Resolution / Size Slider (PNG only) */}
              {format === "png" && (
                <div className="flex flex-col gap-1.5 mb-6">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA]">
                      Resolution
                    </label>
                    <span className="font-mono text-[#8697C4] dark:text-gray-400 font-bold">
                      {size} × {size} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="200"
                    max="800"
                    step="50"
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-full accent-[#3D52A0] dark:accent-[#7091E6] cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-[#8697C4] dark:text-gray-400 px-0.5">
                    <span>200px (Mobile)</span>
                    <span>500px</span>
                    <span>800px (Print)</span>
                  </div>
                </div>
              )}

              {/* Link metadata summary */}
              {selectedLinkObj && (
                <div className="p-3.5 rounded-xl bg-[#EDE8F5]/50 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs text-[#8697C4] dark:text-gray-400 flex flex-col gap-1.5 mb-6">
                  <div className="flex justify-between items-center">
                    <span>QR Target URL:</span>
                    <CopyButton text={qrEncodedUrl} />
                  </div>
                  <p className="font-mono text-[#3D52A0] dark:text-[#7091E6] font-bold truncate">
                    {qrEncodedUrl}
                  </p>
                  <p className="text-[10px] text-[#8697C4] dark:text-gray-400 mt-0.5">
                    Encodes <span className="font-mono text-[#3D52A0] dark:text-[#7091E6]">?via=qr</span> to separate QR scans from direct clicks in Analytics.
                  </p>
                </div>
              )}

              <Button
                variant="primary"
                size="lg"
                onClick={handleDownload}
                loading={loading}
                disabled={!selectedCode}
                className="w-full gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download {format.toUpperCase()}</span>
              </Button>
            </Card>
          </div>

          {/* Pedestal / QR Preview Column */}
          <div className="md:col-span-6 flex flex-col items-center">
            <Card className="w-full p-8 flex flex-col items-center text-center relative overflow-hidden bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
              {/* Soft pedestal glow */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-[#7091E6]/10 rounded-full blur-2xl pointer-events-none" />

              <h4 className="text-xs font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 mb-6">
                Scannable Live Preview
              </h4>

              {/* QR Render Frame */}
              <div className="relative z-10 w-64 h-64 bg-white rounded-2xl border-2 border-[#ADBBDA]/50 dark:border-[#3A3D4E] p-4 shadow-elevated flex items-center justify-center">
                {loading ? (
                  <div className="text-xs text-[#8697C4] flex flex-col items-center gap-2">
                    <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
                    <span>Rendering code...</span>
                  </div>
                ) : error ? (
                  <div className="p-4 text-xs text-red-500 font-medium">
                    {error}
                  </div>
                ) : format === "svg" && svgText ? (
                  <div
                    className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: svgText }}
                  />
                ) : qrBlobUrl ? (
                  <img
                    src={qrBlobUrl}
                    alt={`QR Code for /${selectedCode}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-xs text-[#8697C4]">No preview available</div>
                )}
              </div>

              <p className="relative z-10 text-xs text-[#8697C4] dark:text-gray-400 mt-6 max-w-xs leading-relaxed">
                Scan with any smartphone camera or QR reader to test redirection to destination.
              </p>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

export default function QrStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
        </div>
      }
    >
      <QrStudioContent />
    </Suspense>
  );
}
