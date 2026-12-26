"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Link2,
  ShieldCheck,
  BarChart2,
  QrCode,
  Sparkles,
  CheckCircle2,
  Eye,
} from "lucide-react";
import { Navbar } from "../components/layout/Navbar";
import { Footer } from "../components/layout/Footer";
import { Button } from "../components/ui/Button";
import { FoundationsHeroVisual } from "../components/visuals/FoundationsVisual";
import { ProductShowcase } from "../components/landing/ProductShowcase";
import { publicApi } from "../lib/api";

/* ── Scroll-reveal hook ─────────────────────────────────────────────── */
function useScrollReveal(options = {}) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Respect prefers-reduced-motion
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: options.threshold ?? 0.15, rootMargin: options.rootMargin ?? "0px" }
    );

    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return { ref, isVisible };
}

/* ── Reusable animated wrapper ──────────────────────────────────────── */
function Reveal({ children, delay = 0, className = "" }) {
  const { ref, isVisible } = useScrollReveal();

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: isVisible ? 1 : 0,
        transform: isVisible ? "translateY(0)" : "translateY(20px)",
        transition: `opacity 600ms ease-out ${delay}ms, transform 600ms ease-out ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

export default function LandingPage() {
  const router = useRouter();
  const [previewCode, setPreviewCode] = useState("");
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(null);

  const handleTestPreview = async (e) => {
    e.preventDefault();
    const raw = previewCode.trim();
    if (!raw) return;

    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewData(null);

    try {
      // Strip any leading URL portions so the user can paste a full short URL
      // e.g. "http://localhost:5000/abc123" → "abc123"
      let code = raw.replace(/\+$/, "");
      try {
        const urlObj = new URL(code);
        code = urlObj.pathname.replace(/^\/+/, "").replace(/\+$/, "");
      } catch {
        // Not a full URL — use as-is
      }

      if (!code) {
        setPreviewError("Please enter a valid short code.");
        return;
      }

      const res = await publicApi.getLinkPreview(code);
      setPreviewData(res.data);
    } catch (err) {
      setPreviewError(err.message || "Link preview lookup failed.");
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EDE8F5] dark:bg-[#0f1117] transition-colors duration-200">
      <Navbar />

      <main className="flex-1">
        {/* ── 1. Hero Section ── */}
        <section className="relative overflow-hidden pt-12 pb-20 md:pt-20 md:pb-28">
          {/* Subtle radial ambient illumination */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[500px] bg-gradient-to-b from-[#7091E6]/25 via-[#ADBBDA]/20 to-transparent dark:from-[#7091E6]/15 dark:via-[#3D52A0]/10 blur-3xl pointer-events-none rounded-full" />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
              {/* Left Column: Editorial Headline & Actions */}
              <div className="lg:col-span-7 flex flex-col items-start text-left">
                {/* Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-[#1A1D2E]/80 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] mb-6 shadow-sm">
                  <Sparkles className="w-3.5 h-3.5 text-[#7091E6]" />
                  <span>Foundations for Digital Presence</span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white leading-[1.08] mb-6">
                  Every link has a story.{" "}
                  <span className="bg-gradient-to-r from-[#3D52A0] via-[#7091E6] to-[#3D52A0] dark:from-[#7091E6] dark:via-[#ADBBDA] dark:to-[#7091E6] bg-clip-text text-transparent">
                    Discover yours.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-[#3D52A0]/80 dark:text-[#ADBBDA] font-normal leading-relaxed max-w-xl mb-8">
                  Turn long URLs into simple, shareable links. Track every click, understand where your audience comes from, and discover what gets their attention.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <Button
                    variant="primary"
                    size="md"
                    className="w-full sm:w-auto"
                    onClick={() => router.push("/signup")}
                  >
                    Get Started Free
                  </Button>
                  <Button
                    variant="outline"
                    size="md"
                    className="w-full sm:w-auto"
                    onClick={() => router.push("/login")}
                  >
                    Sign In to Workspace
                  </Button>
                </div>

                {/* Subtext Features */}

              </div>

              {/* Right Column: 3D Geometric Foundations Sculpture */}
              <div className="lg:col-span-5 flex justify-center">
                <FoundationsHeroVisual />
              </div>
            </div>
          </div>
        </section>

        {/* ── 2. Editorial Product Showcase ── */}
        <Reveal>
          <ProductShowcase />
        </Reveal>

        {/* ── 3. Features Grid ── */}
        <section id="features" className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="text-center max-w-2xl mx-auto mb-16">
              <span className="text-xs font-bold uppercase tracking-widest text-[#7091E6]">
                Engineered Capabilities
              </span>
              <h2 className="text-3xl font-bold tracking-tight text-[#1A1D2E] dark:text-white mt-2 mb-4">
                Everything required to scale link sharing safely.
              </h2>
            </div>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <Reveal delay={0}>
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-card dark:shadow-darkCard hover:border-[#7091E6] dark:hover:border-[#7091E6] transition-all h-full">
                <div className="w-12 h-12 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center mb-6">
                  <BarChart2 className="w-6 h-6 stroke-[1.75]" />
                </div>
                <h3 className="text-lg font-bold text-[#1A1D2E] dark:text-white mb-2 tracking-tight">
                  Privacy-First Analytics
                </h3>
                <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed">
                  Raw user-agents and visitor IPs are classified at the Express boundary into device, browser, OS, and country code, then instantly discarded. No IP addresses or tracking cookies are ever recorded.
                </p>
              </div>
            </Reveal>

            {/* Feature 2 */}
            <Reveal delay={120}>
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-card dark:shadow-darkCard hover:border-[#7091E6] dark:hover:border-[#7091E6] transition-all h-full">
                <div className="w-12 h-12 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center mb-6">
                  <QrCode className="w-6 h-6 stroke-[1.75]" />
                </div>
                <h3 className="text-lg font-bold text-[#1A1D2E] dark:text-white mb-2 tracking-tight">
                  Cached QR Code Engine
                </h3>
                <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed">
                  Generate high-resolution PNG and SVG QR codes on-demand. Powered by our in-memory LRU cache so repeated scans and downloads return instantaneously.
                </p>
              </div>
            </Reveal>

            {/* Feature 3 */}
            <Reveal delay={240}>
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-card dark:shadow-darkCard hover:border-[#7091E6] dark:hover:border-[#7091E6] transition-all h-full">
                <div className="w-12 h-12 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center mb-6">
                  <ShieldCheck className="w-6 h-6 stroke-[1.75]" />
                </div>
                <h3 className="text-lg font-bold text-[#1A1D2E] dark:text-white mb-2 tracking-tight">
                  Abuse Moderation &amp; Preview
                </h3>
                <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed">
                  Visitors can inspect destination links before redirecting via <code className="text-[#3D52A0] dark:text-[#7091E6] font-mono font-semibold">/:code+</code>. Anyone can flag spam, phishing, or malware to protect the ecosystem.
                </p>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── 4. Live Link Previewer (Real Backend Integration) ── */}
        <Reveal>
          <section id="inspect" className="py-16 bg-[#EDE8F5]/80 dark:bg-[#151824] border-t border-[#ADBBDA]/30 dark:border-[#2A2D3E] transition-colors scroll-mt-20">
            <div className="max-w-3xl mx-auto px-4 sm:px-6">
              <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl p-8 border border-[#ADBBDA]/60 dark:border-[#2A2D3E] shadow-card dark:shadow-darkCard">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#1A1D2E] dark:text-white">
                      Inspect Any Link with Live Preview
                    </h3>
                    <p className="text-xs text-[#8697C4] dark:text-gray-400">
                      Uses backend preview route: <code className="font-mono text-[#3D52A0] dark:text-[#7091E6]">GET /:code+</code>
                    </p>
                  </div>
                </div>

                <form onSubmit={handleTestPreview} className="flex flex-col sm:flex-row gap-3 mt-4">
                  <input
                    type="text"
                    placeholder="Enter short code (e.g. j74a62k9)"
                    value={previewCode}
                    onChange={(e) => setPreviewCode(e.target.value)}
                    className="flex-1 bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/70 dark:border-[#3A3D4E] rounded-xl px-4 py-2.5 text-sm text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 outline-none focus:border-[#7091E6]"
                  />
                  <Button variant="primary" size="md" type="submit" loading={previewLoading}>
                    Inspect Link
                  </Button>
                </form>

                {previewError && (
                  <div className="mt-4 p-3 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
                    {previewError}
                  </div>
                )}

                {previewData && (
                  <div className="mt-5 p-4 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#222638] border border-[#ADBBDA]/50 dark:border-[#3A3D4E] text-xs flex flex-col gap-2">
                    <div className="flex justify-between items-center pb-2 border-b border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
                      <span className="text-[#8697C4] dark:text-gray-400 font-semibold uppercase">Short Code</span>
                      <span className="font-mono font-bold text-[#3D52A0] dark:text-[#7091E6]">{previewData.shortCode}</span>
                    </div>
                    <div className="flex justify-between items-center pb-2 border-b border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
                      <span className="text-[#8697C4] dark:text-gray-400 font-semibold uppercase">Destination</span>
                      <a
                        href={previewData.originalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[#7091E6] hover:underline truncate max-w-[280px]"
                      >
                        {previewData.originalUrl}
                      </a>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#8697C4] dark:text-gray-400 font-semibold uppercase">Safety Status</span>
                      <span className={previewData.isActive ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-red-500 dark:text-rose-400 font-bold"}>
                        {previewData.message}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </Reveal>

      </main>

      <Footer />
    </div>
  );
}
