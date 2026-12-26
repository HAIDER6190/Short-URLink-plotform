import React from "react";
import {
  Link2,
  ArrowDown,
  BarChart3,
  QrCode,
  TrendingUp,
  Sparkles,
} from "lucide-react";

export function ProductShowcase() {
  return (
    <section
      id="product"
      className="py-20 md:py-28 bg-[#EDE8F5]/60 dark:bg-[#121520] border-y border-[#ADBBDA]/30 dark:border-[#2A2D3E] relative overflow-hidden transition-colors duration-200"
    >
      {/* Subtle atmospheric gradient echo */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[550px] bg-gradient-to-br from-[#7091E6]/12 via-[#ADBBDA]/10 to-transparent dark:from-[#7091E6]/10 dark:via-[#3D52A0]/10 blur-3xl pointer-events-none rounded-full" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/90 dark:bg-[#1A1D2E]/90 border border-[#ADBBDA]/60 dark:border-[#2A2D3E] text-xs font-bold uppercase tracking-widest text-[#3D52A0] dark:text-[#ADBBDA] mb-4 shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-[#7091E6]" />
            <span>Product Showcase</span>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white leading-tight mb-4">
            One link.{" "}
            <span className="bg-gradient-to-r from-[#3D52A0] via-[#7091E6] to-[#3D52A0] dark:from-[#7091E6] dark:via-[#ADBBDA] dark:to-[#7091E6] bg-clip-text text-transparent">
              A clearer picture.
            </span>
          </h2>

          <p className="text-base sm:text-lg text-[#3D52A0]/80 dark:text-[#ADBBDA] font-normal leading-relaxed max-w-2xl mx-auto">
            Create shorter links, share them anywhere, and understand the activity behind every click.
          </p>
        </div>

        {/* ── ROW 1: CREATE — full width ── */}
        <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl border border-[#ADBBDA]/50 dark:border-[#2A2D3E] p-6 sm:p-8 lg:p-10 shadow-card dark:shadow-darkCard transition-all">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] font-mono text-xs font-bold uppercase tracking-wider">
              01 • CREATE
            </span>
            <span className="text-[11px] font-medium text-[#8697C4] dark:text-gray-400">
              URL Transformation
            </span>
          </div>
          <h3 className="text-xl font-bold text-[#1A1D2E] dark:text-white tracking-tight mb-2">
            Long URLs into simple links
          </h3>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed mb-6 max-w-xl">
            Compress complex addresses with bulky parameters into a concise, memorable handle.
          </p>

          {/* Static Visual: Long URL → Short URL — side-by-side on desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-4 lg:gap-0 items-center">
            {/* Long URL Specimen */}
            <div className="p-4 rounded-2xl bg-[#EDE8F5]/40 dark:bg-[#222638] border border-[#ADBBDA]/40 dark:border-[#3A3D4E]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400">
                  Original Destination
                </span>
                <span className="text-[10px] font-mono text-[#8697C4] dark:text-gray-400">96 characters</span>
              </div>
              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-md bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0 border border-[#ADBBDA]/40 dark:border-[#3A3D4E] mt-0.5">
                  <Link2 className="w-3.5 h-3.5" />
                </div>
                <div className="font-mono text-xs text-[#1A1D2E] dark:text-gray-200 break-all leading-snug">
                  <span className="text-[#3D52A0] dark:text-[#7091E6] font-semibold">acme.co</span>
                  <span className="text-[#8697C4] dark:text-gray-400">/resources/annual-report-2026</span>
                  <span className="text-[#7091E6]/80 dark:text-[#ADBBDA] block text-[11px] mt-1.5 bg-white/80 dark:bg-[#1A1D2E]/80 px-2 py-0.5 rounded border border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
                    ?utm_source=spring{"&"}campaign=launch
                  </span>
                </div>
              </div>
            </div>

            {/* Transformation Arrow */}
            <div className="flex items-center justify-center px-4">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/50 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#ADBBDA] text-[11px] font-semibold">
                <ArrowDown className="w-3 h-3 text-[#7091E6] lg:-rotate-90" />
                <span>Condensed to 8 chars</span>
              </div>
            </div>

            {/* Shortened URL Output */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-white via-[#EDE8F5]/30 to-white dark:from-[#1A1D2E] dark:via-[#222638] dark:to-[#1A1D2E] border-2 border-[#7091E6]/40 dark:border-[#7091E6]/50 shadow-sm">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA]">
                  Shortened Result
                </span>
                <span className="text-[10px] font-mono font-semibold text-[#7091E6] bg-[#EDE8F5] dark:bg-[#2A2D3E] px-2 py-0.5 rounded">
                  Collision-Safe
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#3D52A0] dark:bg-[#4E67C0] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Sparkles className="w-4 h-4 text-[#ADBBDA]" />
                </div>
                <div className="font-mono text-base font-bold text-[#3D52A0] dark:text-[#7091E6]">
                  short.link/annual-report
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Takeaway */}
          <div className="pt-5 mt-6 border-t border-[#EDE8F5] dark:border-[#2A2D3E]">
            <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#3D52A0] dark:bg-[#7091E6] shrink-0" />
              <span>Removes noisy parameters while preserving target destination routing.</span>
            </p>
          </div>
        </div>

        {/* ── ROW 2: UNDERSTAND + SHARE — two columns ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-8">

          {/* ══════════ 2. UNDERSTAND ══════════ */}
          <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl border border-[#ADBBDA]/50 dark:border-[#2A2D3E] p-6 sm:p-8 shadow-card dark:shadow-darkCard flex flex-col transition-all">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] font-mono text-xs font-bold uppercase tracking-wider">
                02 • UNDERSTAND
              </span>
              <span className="text-[11px] font-medium text-[#8697C4] dark:text-gray-400">
                Analytics Preview
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#1A1D2E] dark:text-white tracking-tight mb-2">
              Activity &amp; discovery sources
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed mb-6">
              Inspect engagement curves over time and see which discovery channels bring clicks.
            </p>

            {/* Static Visual: Click Trends Chart & Traffic Source Breakdown */}
            <div className="flex-1 space-y-3.5">
              {/* Click Trends Chart */}
              <div className="p-4 rounded-2xl bg-[#EDE8F5]/40 dark:bg-[#222638] border border-[#ADBBDA]/40 dark:border-[#3A3D4E]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 flex items-center gap-1.5">
                    <TrendingUp className="w-3 h-3 text-[#7091E6]" />
                    <span>Click Trends (7 Days)</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#7091E6] bg-white dark:bg-[#1A1D2E] px-2 py-0.5 rounded border border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
                    Illustrative Curve
                  </span>
                </div>

                <div className="w-full pt-1">
                  <svg viewBox="0 0 320 85" className="w-full h-20 overflow-visible">
                    <defs>
                      <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7091E6" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#7091E6" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <line x1="10" y1="20" x2="310" y2="20" stroke="#ADBBDA" className="dark:stroke-[#3A3D4E]" strokeOpacity="0.35" strokeDasharray="3 3" />
                    <line x1="10" y1="45" x2="310" y2="45" stroke="#ADBBDA" className="dark:stroke-[#3A3D4E]" strokeOpacity="0.35" strokeDasharray="3 3" />
                    <line x1="10" y1="70" x2="310" y2="70" stroke="#ADBBDA" className="dark:stroke-[#3A3D4E]" strokeOpacity="0.35" />
                    <path d="M 15,65 C 50,62 70,48 105,52 C 140,56 160,25 200,28 C 240,31 265,42 305,38 L 305,70 L 15,70 Z" fill="url(#trendGradient)" />
                    <path d="M 15,65 C 50,62 70,48 105,52 C 140,56 160,25 200,28 C 240,31 265,42 305,38" fill="none" stroke="#7091E6" strokeWidth="2.5" strokeLinecap="round" />
                    <circle cx="15" cy="65" r="3" fill="#3D52A0" className="dark:fill-[#7091E6]" />
                    <circle cx="105" cy="52" r="3" fill="#7091E6" />
                    <circle cx="200" cy="28" r="4" fill="#3D52A0" className="dark:fill-[#7091E6]" stroke="#FFFFFF" strokeWidth="1.5" />
                    <circle cx="305" cy="38" r="3" fill="#7091E6" />
                  </svg>

                  <div className="flex justify-between text-[10px] font-mono text-[#8697C4] dark:text-gray-400 px-1 pt-1 border-t border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
                    <span>Mon</span>
                    <span>Tue</span>
                    <span>Wed</span>
                    <span>Thu</span>
                    <span>Fri</span>
                    <span>Sat</span>
                    <span>Sun</span>
                  </div>
                </div>
              </div>

              {/* Traffic Source Breakdown */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-sm">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] flex items-center gap-1.5">
                    <BarChart3 className="w-3 h-3 text-[#7091E6]" />
                    <span>Traffic Source Breakdown</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#8697C4] dark:text-gray-400">Distribution</span>
                </div>

                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-medium text-[#1A1D2E] dark:text-gray-200">Direct Navigation</span>
                      <span className="font-mono text-[#3D52A0] dark:text-[#7091E6] font-semibold">42%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-full overflow-hidden">
                      <div className="h-full bg-[#3D52A0] dark:bg-[#7091E6] rounded-full" style={{ width: "42%" }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-medium text-[#1A1D2E] dark:text-gray-200">Search Discovery</span>
                      <span className="font-mono text-[#7091E6] font-semibold">30%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-full overflow-hidden">
                      <div className="h-full bg-[#7091E6] rounded-full" style={{ width: "30%" }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-medium text-[#1A1D2E] dark:text-gray-200">Social Media</span>
                      <span className="font-mono text-[#8697C4] dark:text-[#ADBBDA] font-semibold">18%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-full overflow-hidden">
                      <div className="h-full bg-[#8697C4] dark:bg-[#ADBBDA] rounded-full" style={{ width: "18%" }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-medium text-[#1A1D2E] dark:text-gray-200">Campaign Referrals</span>
                      <span className="font-mono text-[#ADBBDA] dark:text-gray-400 font-semibold">10%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-full overflow-hidden">
                      <div className="h-full bg-[#ADBBDA] dark:bg-gray-600 rounded-full" style={{ width: "10%" }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Takeaway */}
            <div className="pt-5 mt-4 border-t border-[#EDE8F5] dark:border-[#2A2D3E]">
              <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7091E6] shrink-0" />
                <span>Aggregated telemetry without storing personal data, cookies, or IPs.</span>
              </p>
            </div>
          </div>

          {/* ══════════ 3. SHARE ══════════ */}
          <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl border border-[#ADBBDA]/50 dark:border-[#2A2D3E] p-6 sm:p-8 shadow-card dark:shadow-darkCard flex flex-col transition-all">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] font-mono text-xs font-bold uppercase tracking-wider">
                03 • SHARE
              </span>
              <span className="text-[11px] font-medium text-[#8697C4] dark:text-gray-400">
                QR &amp; Link Preview
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#1A1D2E] dark:text-white tracking-tight mb-2">
              Distribute across any medium
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed mb-6">
              Pair shortened links with high-resolution QR codes ready for digital or physical touchpoints.
            </p>

            {/* Static Visual: QR Code Preview + Shortened Link */}
            <div className="flex-1 space-y-3.5">
              {/* QR Code Specimen */}
              <div className="p-4 rounded-2xl bg-[#EDE8F5]/40 dark:bg-[#222638] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] flex flex-col items-center">
                <div className="w-full flex items-center justify-between mb-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 flex items-center gap-1.5">
                    <QrCode className="w-3 h-3 text-[#7091E6]" />
                    <span>Visual QR Code Preview</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#7091E6] bg-white dark:bg-[#1A1D2E] px-2 py-0.5 rounded border border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
                    High Resolution
                  </span>
                </div>

                <div className="w-36 h-36 bg-white dark:bg-[#0f1117] p-2.5 rounded-2xl border border-[#ADBBDA]/60 dark:border-[#3A3D4E] shadow-sm flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-full h-full text-[#3D52A0] dark:text-[#7091E6]" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                    <rect x="8" y="8" width="28" height="28" rx="4" fill="currentColor" />
                    <rect x="14" y="14" width="16" height="16" rx="2" className="fill-white dark:fill-[#0f1117]" />
                    <rect x="18" y="18" width="8" height="8" rx="1" fill="currentColor" />
                    <rect x="64" y="8" width="28" height="28" rx="4" fill="currentColor" />
                    <rect x="70" y="14" width="16" height="16" rx="2" className="fill-white dark:fill-[#0f1117]" />
                    <rect x="74" y="18" width="8" height="8" rx="1" fill="currentColor" />
                    <rect x="8" y="64" width="28" height="28" rx="4" fill="currentColor" />
                    <rect x="14" y="70" width="16" height="16" rx="2" className="fill-white dark:fill-[#0f1117]" />
                    <rect x="18" y="74" width="8" height="8" rx="1" fill="currentColor" />
                    <rect x="42" y="10" width="6" height="6" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="42" y="20" width="6" height="10" rx="1" fill="currentColor" />
                    <rect x="42" y="34" width="6" height="6" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="10" y="42" width="6" height="6" rx="1" fill="currentColor" />
                    <rect x="20" y="42" width="10" height="6" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="34" y="42" width="6" height="6" rx="1" fill="currentColor" />
                    <rect x="52" y="42" width="10" height="6" rx="1" fill="currentColor" />
                    <rect x="66" y="42" width="8" height="6" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="78" y="42" width="8" height="6" rx="1" fill="currentColor" />
                    <rect x="52" y="10" width="4" height="8" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="52" y="22" width="4" height="14" rx="1" fill="currentColor" />
                    <rect x="10" y="52" width="6" height="4" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="20" y="52" width="10" height="4" rx="1" fill="currentColor" />
                    <rect x="34" y="52" width="6" height="4" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="42" y="52" width="6" height="6" rx="1" fill="currentColor" />
                    <rect x="52" y="52" width="6" height="6" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="62" y="52" width="6" height="6" rx="1" fill="currentColor" />
                    <rect x="72" y="52" width="14" height="6" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="42" y="62" width="6" height="12" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="52" y="62" width="12" height="6" rx="1" fill="currentColor" />
                    <rect x="68" y="62" width="6" height="12" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="78" y="62" width="8" height="6" rx="1" fill="currentColor" />
                    <rect x="42" y="78" width="12" height="8" rx="1" fill="currentColor" />
                    <rect x="58" y="72" width="6" height="14" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                    <rect x="68" y="78" width="8" height="8" rx="1" fill="currentColor" />
                    <rect x="80" y="72" width="6" height="14" rx="1" className="fill-[#7091E6] dark:fill-[#ADBBDA]" />
                  </svg>
                </div>

                <div className="flex items-center gap-2 mt-3">
                  <span className="text-[10px] font-semibold text-[#3D52A0] dark:text-[#ADBBDA] bg-white dark:bg-[#1A1D2E] px-2 py-0.5 rounded-md border border-[#ADBBDA]/40 dark:border-[#3A3D4E]">
                    Vector SVG
                  </span>
                  <span className="text-[10px] font-semibold text-[#3D52A0] dark:text-[#ADBBDA] bg-white dark:bg-[#1A1D2E] px-2 py-0.5 rounded-md border border-[#ADBBDA]/40 dark:border-[#3A3D4E]">
                    PNG Raster
                  </span>
                </div>
              </div>

              {/* Shortened Link Alongside */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-sm flex items-center justify-between">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="w-7 h-7 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
                    <Link2 className="w-3.5 h-3.5" />
                  </div>
                  <div className="truncate">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 block">
                      Shortened Link
                    </span>
                    <span className="font-mono text-xs sm:text-sm font-bold text-[#3D52A0] dark:text-[#7091E6] truncate block">
                      short.link/annual-report
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-mono font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/60 shrink-0">
                  Ready
                </span>
              </div>
            </div>

            {/* Bottom Takeaway */}
            <div className="pt-5 mt-4 border-t border-[#EDE8F5] dark:border-[#2A2D3E]">
              <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#8697C4] dark:bg-[#7091E6] shrink-0" />
                <span>Instant access across print packaging, slide decks, and digital chats.</span>
              </p>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
