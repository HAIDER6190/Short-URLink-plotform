"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X, ArrowRight, Sun, Moon } from "lucide-react";
import { Button } from "../ui/Button";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { firebaseUser } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-50 w-full bg-[#EDE8F5]/80 dark:bg-[#0f1117]/80 backdrop-blur-md border-b border-[#ADBBDA]/30 dark:border-[#2A2D3E] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
        {/* Brand Text */}
        <Link href="/" className="flex items-center group">
          <div className="flex flex-col">
            <span className="text-lg font-bold tracking-tight text-[#1A1D2E] dark:text-white leading-none">
              ShortLink
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#8697C4] dark:text-[#94A3B8] mt-0.5">
              Platform
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links — shifted right via ml-auto */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#3D52A0]/80 dark:text-[#ADBBDA] ml-auto">
          <Link href="/#product" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
            Product
          </Link>
          <Link href="/#features" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
            Features
          </Link>
          <Link href="/#inspect" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
            Inspect
          </Link>
          <Link href="/#footer" className="hover:text-[#3D52A0] dark:hover:text-white transition-colors">
            Privacy & Trust
          </Link>
        </nav>

        {/* Desktop Right Actions: Theme Toggle & Dashboard */}
        <div className="hidden md:flex items-center gap-3 ml-6">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2.5 rounded-xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E] bg-white/80 dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#ADBBDA] hover:bg-[#EDE8F5]/80 dark:hover:bg-[#2A2D3E] transition-colors shadow-sm select-none"
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-400 stroke-[2.2]" />
            ) : (
              <Moon className="w-4 h-4 text-[#3D52A0] stroke-[2.2]" />
            )}
          </button>

          {firebaseUser && (
            <Link href="/dashboard">
              <Button variant="primary" size="md" className="gap-2">
                <span>Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          )}
        </div>

        {/* Mobile menu trigger & Theme toggle */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E] bg-white/80 dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#ADBBDA]"
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-400 stroke-[2.2]" />
            ) : (
              <Moon className="w-4 h-4 text-[#3D52A0] stroke-[2.2]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-xl text-[#3D52A0] dark:text-[#ADBBDA] hover:bg-[#EDE8F5] dark:hover:bg-[#1A1D2E] transition-colors"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white/95 dark:bg-[#1A1D2E]/95 backdrop-blur-lg border-b border-[#ADBBDA]/50 dark:border-[#2A2D3E] px-6 py-6 flex flex-col gap-4 shadow-xl">
          <nav className="flex flex-col gap-3 text-sm font-medium text-[#3D52A0] dark:text-[#ADBBDA]">
            <Link
              href="/#product"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1 hover:text-[#7091E6] dark:hover:text-white"
            >
              Product
            </Link>
            <Link
              href="/#features"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1 hover:text-[#7091E6] dark:hover:text-white"
            >
              Features
            </Link>
            <Link
              href="/#inspect"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1 hover:text-[#7091E6] dark:hover:text-white"
            >
              Inspect
            </Link>
            <Link
              href="/#footer"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1 hover:text-[#7091E6] dark:hover:text-white"
            >
              Privacy & Trust
            </Link>
          </nav>

          {firebaseUser && (
            <div className="pt-4 border-t border-[#EDE8F5] dark:border-[#2A2D3E] flex flex-col gap-2.5">
              <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" size="md" className="w-full">
                  Go to Dashboard
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
