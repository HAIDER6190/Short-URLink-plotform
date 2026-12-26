"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Link2,
  Lock,
  FileText,
  Info,
  ArrowLeft,
  ArrowRight,
  Send,
  ExternalLink,
  RotateCcw,
} from "lucide-react";
import { publicApi } from "../../lib/api";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { Navbar } from "../../components/layout/Navbar";
import { Footer } from "../../components/layout/Footer";

const CATEGORIES = [
  {
    value: "phishing",
    label: "Phishing & Fraud",
    description: "Fake login pages, credential harvesting, banking fraud, or impersonation.",
    icon: Lock,
  },
  {
    value: "malware",
    label: "Malware & Harmful Software",
    description: "Direct links to viruses, trojans, ransomware, or malicious downloads.",
    icon: ShieldAlert,
  },
  {
    value: "spam",
    label: "Spam & Deceptive Ads",
    description: "Unsolicited commercial marketing, misleading offers, or mass message campaigns.",
    icon: AlertCircle,
  },
  {
    value: "inappropriate_content",
    label: "Inappropriate or Illicit Content",
    description: "Violent material, hate speech, adult content, or other harmful violations.",
    icon: ShieldCheck,
  },
  {
    value: "copyright_violation",
    label: "Copyright & Intellectual Property",
    description: "Unauthorized distribution of copyrighted materials, counterfeit goods, or DMCA infringements.",
    icon: FileText,
  },
  {
    value: "other",
    label: "Other Policy Violations",
    description: "Any other behavior violating our Terms of Service or acceptable use policies.",
    icon: Info,
  },
];

function extractShortCode(input) {
  if (!input) return "";
  let cleaned = input.trim();
  // Remove trailing preview indicator '+' if user entered preview link
  if (cleaned.endsWith("+")) {
    cleaned = cleaned.slice(0, -1).trim();
  }
  // Try URL constructor
  try {
    if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
      const parsed = new URL(cleaned);
      const segments = parsed.pathname.split("/").filter(Boolean);
      return segments[segments.length - 1] || cleaned;
    }
  } catch {
    // Ignore URL parse errors
  }
  // If format is domain/code or path/code
  if (cleaned.includes("/")) {
    const segments = cleaned.split("/").filter(Boolean);
    return segments[segments.length - 1] || cleaned;
  }
  return cleaned;
}

export default function ReportAbusePage() {
  const [urlInput, setUrlInput] = useState("");
  const [category, setCategory] = useState("");
  const [explanation, setExplanation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submittedReport, setSubmittedReport] = useState(null);

  const derivedCode = extractShortCode(urlInput);

  const handleUrlChange = (e) => {
    setUrlInput(e.target.value);
    if (fieldErrors.shortCode) {
      setFieldErrors((prev) => ({ ...prev, shortCode: null }));
    }
  };

  const handleCategorySelect = (val) => {
    setCategory(val);
    if (fieldErrors.category) {
      setFieldErrors((prev) => ({ ...prev, category: null }));
    }
  };

  const handleExplanationChange = (e) => {
    const val = e.target.value;
    if (val.length <= 1000) {
      setExplanation(val);
      if (fieldErrors.explanation) {
        setFieldErrors((prev) => ({ ...prev, explanation: null }));
      }
    }
  };

  const validateForm = () => {
    const errors = {};
    const code = derivedCode.trim();

    if (!code) {
      errors.shortCode = "Please enter the short link or alias code you wish to report.";
    } else if (code.length > 20) {
      errors.shortCode = "The short code cannot exceed 20 characters.";
    }

    if (!category) {
      errors.category = "Please select a violation category that best describes the issue.";
    }

    if (explanation && explanation.length > 1000) {
      errors.explanation = "Explanation must be 1000 characters or fewer.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);
    const shortCode = derivedCode.trim();

    try {
      const response = await publicApi.submitAbuseReport({
        shortCode,
        reportCategory: category,
        explanation: explanation.trim() || undefined,
      });

      if (response && response.success) {
        setSubmittedReport(response.data);
      } else {
        throw new Error(response?.message || "Failed to submit abuse report.");
      }
    } catch (err) {
      setError(
        err.message ||
          "An unexpected error occurred while submitting your report. Please try again shortly."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setUrlInput("");
    setCategory("");
    setExplanation("");
    setError(null);
    setFieldErrors({});
    setSubmittedReport(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EDE8F5] dark:bg-[#0f1117] text-[#1A1D2E] dark:text-[#F1F5F9] transition-colors">
      <Navbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        {/* Navigation Breadcrumb */}
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8697C4] dark:text-[#94A3B8] hover:text-[#3D52A0] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Page Header */}
        <div className="mb-10 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#7091E6]/15 dark:bg-[#3D52A0]/30 border border-[#7091E6]/30 text-[#3D52A0] dark:text-[#ADBBDA] text-xs font-semibold mb-3">
            <ShieldAlert className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6]" />
            <span>Platform Trust & Safety</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white">
            Report Abuse
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#8697C4] dark:text-[#94A3B8] max-w-2xl leading-relaxed">
            ShortLink is committed to a safe, trustworthy web. If you encountered a link used for
            phishing, malware distribution, scams, or other policy violations, report it below.
            Our security team reviews every report and deactivates harmful links immediately.
          </p>
        </div>

        {/* Success Confirmation Card */}
        {submittedReport ? (
          <Card className="p-8 sm:p-10 border-emerald-300 dark:border-emerald-800/80 bg-white dark:bg-[#1A1D2E] shadow-xl">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-5 shadow-sm">
                <CheckCircle2 className="w-9 h-9 stroke-[2.2]" />
              </div>

              <h2 className="text-2xl font-bold text-[#1A1D2E] dark:text-white tracking-tight">
                Report Submitted Successfully
              </h2>
              <p className="mt-2 text-sm text-[#8697C4] dark:text-[#94A3B8] max-w-lg leading-relaxed">
                Thank you for helping keep our ecosystem secure. Our automated security pipeline and
                moderation staff have received your report.
              </p>

              {/* Report Details Box */}
              <div className="w-full max-w-md mt-6 p-5 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#141722] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] text-left flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs pb-2 border-b border-[#ADBBDA]/30 dark:border-[#2A2D3E]">
                  <span className="text-[#8697C4] dark:text-[#94A3B8] font-medium">Report Reference:</span>
                  <span className="font-mono font-bold text-[#1A1D2E] dark:text-white">
                    #{submittedReport.id}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pb-2 border-b border-[#ADBBDA]/30 dark:border-[#2A2D3E]">
                  <span className="text-[#8697C4] dark:text-[#94A3B8] font-medium">Reported Code:</span>
                  <span className="font-mono font-bold text-[#3D52A0] dark:text-[#7091E6]">
                    {submittedReport.shortCode}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pb-2 border-b border-[#ADBBDA]/30 dark:border-[#2A2D3E]">
                  <span className="text-[#8697C4] dark:text-[#94A3B8] font-medium">Category:</span>
                  <span className="capitalize font-semibold text-[#1A1D2E] dark:text-white">
                    {submittedReport.category?.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8697C4] dark:text-[#94A3B8] font-medium">Status:</span>
                  <Badge variant="warning" size="sm">
                    {submittedReport.status || "Pending Review"}
                  </Badge>
                </div>
              </div>

              {/* Next Steps Guidance */}
              <div className="w-full max-w-md mt-5 p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-left text-xs text-amber-800 dark:text-amber-300">
                <p className="font-semibold mb-1">What happens next?</p>
                <p className="leading-relaxed text-amber-700 dark:text-amber-400">
                  Our moderators cross-reference the target URL with threat intelligence databases. If
                  harmful activity is confirmed, the link is deactivated platform-wide and the account is
                  flagged.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 mt-8 w-full max-w-md">
                <Button
                  variant="outline"
                  size="md"
                  onClick={handleReset}
                  className="w-full sm:flex-1 gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Report Another Link</span>
                </Button>
                <Link href="/" className="w-full sm:flex-1">
                  <Button variant="primary" size="md" className="w-full gap-2">
                    <span>Back to Home</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          /* Submission Form Card */
          <Card className="p-6 sm:p-10 border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-card dark:shadow-darkCard bg-white dark:bg-[#1A1D2E]">
            {error && (
              <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/60 flex items-start gap-3 text-xs sm:text-sm text-red-600 dark:text-rose-300 font-medium animate-fadeIn">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-500 dark:text-rose-400" />
                <div className="flex-1">
                  <p className="font-bold">Submission Error</p>
                  <p className="mt-0.5 text-xs text-red-700 dark:text-rose-400">{error}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-8">
              {/* Field 1: Target Link / Short Code */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] mb-2">
                  1. Link or Short Code being reported <span className="text-red-500">*</span>
                </label>
                <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mb-3">
                  Paste the full shortened URL (e.g. <code className="text-[#3D52A0] dark:text-[#7091E6] font-mono">http://localhost:5000/xyz</code>) or enter just the alias code.
                </p>

                <div className="relative flex items-center">
                  <div className="absolute left-3.5 pointer-events-none text-[#8697C4] dark:text-[#94A3B8]">
                    <Link2 className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={urlInput}
                    onChange={handleUrlChange}
                    placeholder="e.g. short.link/malicious-code or malicious-code"
                    className={`w-full bg-white dark:bg-[#141722] border rounded-xl pl-10 pr-4 py-3 text-sm text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#7091E6]/20 ${
                      fieldErrors.shortCode
                        ? "border-red-400 dark:border-red-500 focus:border-red-500"
                        : "border-[#ADBBDA]/70 dark:border-[#3A3D4E] focus:border-[#7091E6]"
                    }`}
                  />
                </div>

                {/* Live parsed short code indicator */}
                {derivedCode && (
                  <div className="mt-2 flex items-center gap-2 text-xs text-[#3D52A0] dark:text-[#ADBBDA]">
                    <span className="text-[#8697C4] dark:text-[#94A3B8]">Target Short Code:</span>
                    <span className="font-mono font-semibold px-2 py-0.5 rounded bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/50 dark:border-[#3A3D4E]">
                      {derivedCode}
                    </span>
                  </div>
                )}

                {fieldErrors.shortCode && (
                  <p className="text-xs text-red-500 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.shortCode}</span>
                  </p>
                )}
              </div>

              {/* Field 2: Report Category */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] mb-2">
                  2. Reason for reporting (Category) <span className="text-red-500">*</span>
                </label>
                <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mb-3">
                  Select the category that most accurately describes how this link violates safety policies.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const isSelected = category === cat.value;
                    return (
                      <div
                        key={cat.value}
                        onClick={() => handleCategorySelect(cat.value)}
                        className={`cursor-pointer rounded-xl p-4 border transition-all duration-200 flex items-start gap-3 ${
                          isSelected
                            ? "bg-[#7091E6]/10 dark:bg-[#3D52A0]/25 border-[#7091E6] dark:border-[#7091E6] ring-2 ring-[#7091E6]/20 shadow-sm"
                            : "bg-[#EDE8F5]/30 dark:bg-[#141722]/50 border-[#ADBBDA]/50 dark:border-[#2A2D3E] hover:border-[#7091E6]/60 dark:hover:border-[#3A3D4E]"
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "bg-[#3D52A0] dark:bg-[#7091E6] text-white"
                              : "bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA]"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#1A1D2E] dark:text-white">
                              {cat.label}
                            </span>
                            {isSelected && (
                              <CheckCircle2 className="w-4 h-4 text-[#7091E6] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-[#8697C4] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                            {cat.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {fieldErrors.category && (
                  <p className="text-xs text-red-500 font-medium mt-2 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.category}</span>
                  </p>
                )}
              </div>

              {/* Field 3: Additional Details / Explanation */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA]">
                    3. Additional Details & Evidence (Optional)
                  </label>
                  <span className="text-xs font-mono text-[#8697C4] dark:text-[#94A3B8]">
                    {explanation.length} / 1000
                  </span>
                </div>
                <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mb-3">
                  Include context such as what website was mimicked, redirect destinations, or message headers if relevant.
                </p>

                <textarea
                  rows={4}
                  value={explanation}
                  onChange={handleExplanationChange}
                  placeholder="Provide any additional context or details that could assist our investigation..."
                  className={`w-full bg-white dark:bg-[#141722] border rounded-xl p-3.5 text-sm text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#7091E6]/20 resize-none ${
                    fieldErrors.explanation
                      ? "border-red-400 dark:border-red-500 focus:border-red-500"
                      : "border-[#ADBBDA]/70 dark:border-[#3A3D4E] focus:border-[#7091E6]"
                  }`}
                />

                {fieldErrors.explanation && (
                  <p className="text-xs text-red-500 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.explanation}</span>
                  </p>
                )}
              </div>

              {/* Privacy Notice Card */}
              <div className="p-4 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#141722] border border-[#ADBBDA]/40 dark:border-[#2A2D3E] flex items-start gap-3">
                <Info className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6] shrink-0 mt-0.5" />
                <div className="text-xs text-[#8697C4] dark:text-[#94A3B8] leading-relaxed">
                  <span className="font-semibold text-[#1A1D2E] dark:text-white">
                    Privacy Protection:{" "}
                  </span>
                  Abuse reports are submitted confidentially. ShortLink does not collect or store your
                  name or contact info for public submissions. Your IP is used solely for anti-abuse rate
                  limiting and will never be disclosed to the link owner.
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  disabled={submitting}
                  className="w-full sm:w-auto px-8 gap-2 font-bold shadow-md"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? "Submitting Report..." : "Submit Abuse Report"}</span>
                </Button>
              </div>
            </form>
          </Card>
        )}
      </main>

      <Footer />
    </div>
  );
}
