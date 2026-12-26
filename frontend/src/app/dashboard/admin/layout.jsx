"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Link2 } from "lucide-react";
import { useAuth } from "../../../context/AuthContext";

export default function AdminLayout({ children }) {
  const router = useRouter();
  const { backendUser, loading } = useAuth();

  useEffect(() => {
    if (loading || !backendUser) return;
    if (backendUser.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [backendUser, loading, router]);

  if (loading || !backendUser) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#3D52A0] to-[#7091E6] flex items-center justify-center text-white animate-pulse shadow-md">
            <Link2 className="w-5 h-5" />
          </div>
          <span className="text-xs font-semibold text-[#8697C4]">Loading admin workspace...</span>
        </div>
      </div>
    );
  }

  if (backendUser.role !== "admin") {
    return null;
  }

  return children;
}
