"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Users, ShieldAlert, UserCheck } from "lucide-react";
import { DashboardHeader } from "../../../../components/layout/DashboardHeader";
import { Card } from "../../../../components/ui/Card";
import { Badge } from "../../../../components/ui/Badge";
import { TableSkeleton } from "../../../../components/ui/TableSkeleton";
import { adminApi } from "../../../../lib/api";
import { formatDate, formatNumber } from "../../../../lib/utils";
import { useAuth } from "../../../../context/AuthContext";

function getBanStatus(user) {
  if (!user.is_active) {
    return { label: "Inactive", variant: "neutral" };
  }
  if (user.banned_until && new Date(user.banned_until) > new Date()) {
    const isPermanent = new Date(user.banned_until).getFullYear() >= 9999;
    if (isPermanent) {
      return { label: "Permanently Banned", variant: "danger" };
    }
    const daysLeft = Math.ceil(
      (new Date(user.banned_until) - new Date()) / (1000 * 60 * 60 * 24)
    );
    return {
      label: `Banned (${daysLeft}d left)`,
      variant: "danger",
    };
  }
  return { label: "Active", variant: "success" };
}

export default function AdminUsersPage() {
  const { backendUser } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUsers();
      setUsers(res?.data || []);
    } catch (err) {
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // Real statistics derived from all fetched users
  const totalActiveUsers = users.filter((u) => getBanStatus(u).label === "Active").length;
  const totalBannedUsers = users.filter((u) => getBanStatus(u).variant === "danger").length;

  // Filter users by search and status filter (All, Active, Banned)
  const filteredUsers = users.filter((user) => {
    const name = (user.full_name || "").toLowerCase();
    const email = (user.email || "").toLowerCase();
    const query = searchQuery.toLowerCase();

    const matchesSearch = name.includes(query) || email.includes(query);

    const status = getBanStatus(user);
    const matchesStatus =
      statusFilter === "all"
        ? true
        : statusFilter === "active"
        ? status.label === "Active"
        : statusFilter === "banned"
        ? status.variant === "danger"
        : true;

    return matchesSearch && matchesStatus;
  });

  return (
    <div>
      <DashboardHeader
        title="Users"
        subtitle="Click any user to view their profile, links and ban controls."
        showCreateLink={false}
      />

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      {/* TASK 6: Two medium statistics cards for Admin Users */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 mb-6">
        <Card hover className="p-3.5 sm:p-5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] block truncate">
              Global Active Users
            </span>
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white mt-1">
              {loading ? (
                <span className="inline-block w-12 h-7 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
              ) : (
                formatNumber(totalActiveUsers)
              )}
            </p>
            <p className="text-[11px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-1 font-medium truncate">
              Users in good standing
            </p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <UserCheck className="w-4 h-4 sm:w-6 sm:h-6 stroke-[1.8]" />
          </div>
        </Card>

        <Card hover className="p-3.5 sm:p-5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] block truncate">
              Global Banned Users
            </span>
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white mt-1">
              {loading ? (
                <span className="inline-block w-12 h-7 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
              ) : (
                formatNumber(totalBannedUsers)
              )}
            </p>
            <p className="text-[11px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-1 font-medium truncate">
              Suspended or permanently banned
            </p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-900/60 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <ShieldAlert className="w-4 h-4 sm:w-6 sm:h-6 stroke-[1.8]" />
          </div>
        </Card>
      </div>

      {/* TASK 5: Filter and Search Bar for Admin Users */}
      <Card className="mb-6 p-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#8697C4] dark:text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search user by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] rounded-xl pl-10 pr-4 py-2 text-xs text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 outline-none focus:border-[#7091E6]"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider hidden sm:inline">
              Filter:
            </span>
            <div className="inline-flex items-center p-1 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs font-semibold w-full sm:w-auto justify-between sm:justify-start">
              {[
                { id: "all", label: "All statuses" },
                { id: "active", label: "Active" },
                { id: "banned", label: "Banned" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    statusFilter === t.id
                      ? "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-white shadow-sm font-bold"
                      : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* TASK 2: Table design with outer border, rounded corners, visible row borders */}
      <Card className="p-0 overflow-hidden border border-[#ADBBDA]/50 dark:border-[#2A2D3E] rounded-2xl shadow-card dark:shadow-darkCard">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#EDE8F5]/70 dark:bg-[#222638] border-b border-[#ADBBDA]/40 dark:border-[#2A2D3E] text-[11px] uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] font-semibold">
                {/* TASK 3: Sticky Name column */}
                <th className="px-5 py-3.5 sticky left-0 z-20 bg-[#EDE8F5] dark:bg-[#222638] border-r border-[#ADBBDA]/40 dark:border-[#2A2D3E]">
                  Name
                </th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
              {loading ? (
                <TableSkeleton
                  rows={6}
                  label="Loading users"
                  columns={[
                    { width: "w-28", sticky: true },
                    { width: "w-44" },
                    { variant: "pill", width: "w-16" },
                    { variant: "pill", width: "w-20" },
                    { width: "w-24" },
                  ]}
                />
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-[#8697C4] dark:text-gray-400">
                    {searchQuery || statusFilter !== "all"
                      ? "No users match the search and filter criteria."
                      : "No users found."}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const status = getBanStatus(user);
                  return (
                    <tr
                      key={user.id}
                      className="group cursor-pointer hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]/60 transition-colors"
                      onClick={() =>
                        router.push(`/dashboard/admin/users/${user.id}`)
                      }
                    >
                      {/* TASK 3: Sticky Name column */}
                      <td className="px-5 py-3.5 font-medium text-[#1A1D2E] dark:text-white sticky left-0 z-10 bg-white dark:bg-[#1A1D2E] group-hover:bg-[#F5F3FA] dark:group-hover:bg-[#242738] border-r border-[#EDE8F5] dark:border-[#2A2D3E] transition-colors whitespace-nowrap">
                        {user.full_name}
                      </td>
                      <td className="px-5 py-3.5 text-[#3D52A0]/80 dark:text-gray-300">
                        {user.email}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={
                            user.role === "admin" ? "primary" : "default"
                          }
                          size="sm"
                        >
                          {user.role}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant={status.variant} size="sm">
                          {status.label}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-[#8697C4] dark:text-gray-400 whitespace-nowrap">
                        {formatDate(user.created_at)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
