"use client";

import React from "react";
import Link from "next/link";
import { Link2, ShieldCheck, CheckCircle2 } from "lucide-react";

export function Footer() {
  return (
    <footer id="footer" className="w-full bg-[#EDE8F5] dark:bg-[#0f1117] border-t border-[#ADBBDA]/40 dark:border-[#2A2D3E] pt-16 pb-12 text-[#3D52A0] dark:text-[#ADBBDA] transition-colors scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-[#ADBBDA]/30 dark:border-[#2A2D3E]">
          {/* Column 1: Brand */}
          <div className="md:col-span-1 flex flex-col gap-3">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#3D52A0] to-[#7091E6] flex items-center justify-center text-white">
                <Link2 className="w-4 h-4" />
              </div>
              <span className="text-base font-bold tracking-tight text-[#1A1D2E] dark:text-white">
                ShortLink
              </span>
            </Link>
            <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] leading-relaxed">
              Privacy-first URL shortener with aggregated click tracking, device analytics, and scannable QR generation.
            </p>
          </div>

          {/* Column 2: Platform Links */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#1A1D2E] dark:text-white mb-3">
              Platform
            </h4>
            <ul className="flex flex-col gap-2 text-xs text-[#3D52A0]/80 dark:text-[#ADBBDA]/80">
              <li>
                <Link href="/dashboard" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
                  Overview Dashboard
                </Link>
              </li>
              <li>
                <Link href="/dashboard/links" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
                  Link Management
                </Link>
              </li>
              <li>
                <Link href="/dashboard/analytics" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
                  Traffic Analytics
                </Link>
              </li>
              <li>
                <Link href="/dashboard/qr" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
                  QR Studio
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Architecture & Security */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#1A1D2E] dark:text-white mb-3">
              Security & Privacy
            </h4>
            <ul className="flex flex-col gap-2 text-xs text-[#3D52A0]/80 dark:text-[#ADBBDA]/80">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Zero raw user-agents stored</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Zero IP address logging</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>PostgreSQL parameterized queries</span>
              </li>

            </ul>
          </div>

          {/* Column 4: Links / Trust */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#1A1D2E] dark:text-white mb-3">
              Abuse & Compliance
            </h4>
            <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] leading-relaxed mb-3">
              Encountered a harmful link? Submit a report directly to our abuse moderation pipeline.
            </p>
            <Link
              href="/report-abuse"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3D52A0] dark:text-[#7091E6] hover:text-[#7091E6] dark:hover:text-white transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Report Abuse</span>
            </Link>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8697C4] dark:text-[#94A3B8]">
          <p>© {new Date().getFullYear()} ShortLink Platform. Inspired by Shopify Editions Foundations.</p>
        </div>
      </div>
    </footer>
  );
}
