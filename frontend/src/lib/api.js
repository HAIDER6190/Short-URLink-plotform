const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

let tokenGetter = () => null;

export function setAuthTokenGetter(fn) {
  tokenGetter = fn;
}

export async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const token = await tokenGetter();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers,
  };

  let res;
  try {
    res = await fetch(url, config);
  } catch (networkError) {
    throw new Error(
      "Unable to connect to ShortLink server. Please check your network or ensure the backend is running on " +
        BASE_URL
    );
  }

  // Handle binary/image responses like QR codes
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("image/png") || contentType.includes("image/svg+xml")) {
    if (!res.ok) {
      throw new Error(`Failed to download image (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    return blob;
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (data?.banned && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("shortlink:banned", { detail: data }));
    }
    const errorMsg =
      data?.error ||
      data?.message ||
      (typeof data === "string" ? data : `Request failed with status ${res.status}`);
    const err = new Error(errorMsg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

// ── Auth Endpoints ────────────────────────────────────────────────────────
export const authApi = {
  register: (payload) => request("/api/v1/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) => request("/api/v1/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  checkVerificationStatus: (idToken) =>
    request("/api/v1/auth/verification-status", {
      method: "POST",
      body: JSON.stringify({ idToken }),
    }),
};

// ── User Endpoints ────────────────────────────────────────────────────────
export const userApi = {
  getProfile: () => request("/api/v1/users/me", { method: "GET" }),
  updateProfile: (payload) => request("/api/v1/users/me", { method: "PATCH", body: JSON.stringify(payload) }),
};

// ── URL Endpoints ─────────────────────────────────────────────────────────
export const urlApi = {
  createUrl: (payload) => request("/api/v1/urls", { method: "POST", body: JSON.stringify(payload) }),
  listUrls: (options = {}) => {
    const opts = options && typeof options === "object" ? options : {};
    const params = new URLSearchParams();
    if (opts.folderId !== undefined && opts.folderId !== null && opts.folderId !== "") {
      params.set("folderId", String(opts.folderId));
    }
    if (typeof opts.search === "string" && opts.search.trim() !== "") {
      params.set("search", opts.search.trim());
    }
    if (opts.status && opts.status !== "all") {
      params.set("status", String(opts.status));
    }
    if (opts.sort) {
      params.set("sort", String(opts.sort));
    }
    if (opts.page !== undefined) {
      params.set("page", String(opts.page));
    }
    if (opts.limit !== undefined) {
      params.set("limit", String(opts.limit));
    }
    const qs = params.toString();
    return request(qs ? `/api/v1/urls?${qs}` : "/api/v1/urls", { method: "GET" });
  },
  getUrlDetails: (code) => request(`/api/v1/urls/${encodeURIComponent(code)}`, { method: "GET" }),
  moveToFolder: (code, folderId) =>
    request(`/api/v1/urls/${encodeURIComponent(code)}/folder`, {
      method: "PATCH",
      body: JSON.stringify({ folderId: folderId ?? null }),
    }),
  deactivateUrl: (code) => request(`/api/v1/urls/${encodeURIComponent(code)}`, { method: "DELETE" }),
  getUrlStats: (code) => request(`/api/v1/urls/${encodeURIComponent(code)}/stats`, { method: "GET" }),
  getQrCodeBlob: (code, format = "png", size = 300) =>
    request(`/api/v1/urls/${encodeURIComponent(code)}/qr?format=${format}&size=${size}`, { method: "GET" }),
  recordQrDownload: (code, format = "png") =>
    request(`/api/v1/urls/${encodeURIComponent(code)}/qr/download`, {
      method: "POST",
      body: JSON.stringify({ format }),
    }),
  checkAlias: (alias) =>
    request(`/api/v1/urls/check-alias?alias=${encodeURIComponent(alias)}`, { method: "GET" }),
};

// ── Folder Endpoints ──────────────────────────────────────────────────────
export const folderApi = {
  list: () => request("/api/v1/folders", { method: "GET" }),
  create: (name) =>
    request("/api/v1/folders", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  rename: (id, name) =>
    request(`/api/v1/folders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }),
  remove: (id) =>
    request(`/api/v1/folders/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

// ── Analytics Endpoints ───────────────────────────────────────────────────
function buildAnalyticsQuery({ period = "30d", folderId, shortCode, tz } = {}) {
  const params = new URLSearchParams({ period });
  if (folderId && folderId !== "all") {
    params.set("folderId", String(folderId));
  }
  if (typeof shortCode === "string" && shortCode.trim() !== "") {
    params.set("shortCode", shortCode.trim());
  }
  if (typeof tz === "string" && tz.trim() !== "") {
    params.set("tz", tz.trim());
  }
  return params.toString();
}

export const analyticsApi = {
  getOverview: (options = {}) => {
    const params = new URLSearchParams();
    if (options?.period) {
      params.set("period", String(options.period));
    }
    if (typeof options?.tz === "string" && options.tz.trim() !== "") {
      params.set("tz", options.tz.trim());
    }
    const qs = params.toString();
    return request(qs ? `/api/v1/analytics/overview?${qs}` : "/api/v1/analytics/overview", {
      method: "GET",
    });
  },
  getDailyClicks: (period = "30d") =>
    request(`/api/v1/analytics/clicks?period=${encodeURIComponent(period)}`, { method: "GET" }),
  getTrends: (filters = {}) =>
    request(`/api/v1/analytics/trends?${buildAnalyticsQuery(filters)}`, { method: "GET" }),
  getPeakActivity: (filters = {}) =>
    request(`/api/v1/analytics/peak-activity?${buildAnalyticsQuery(filters)}`, { method: "GET" }),
  getTopLinks: (limit = 5, status = "all") =>
    request(
      `/api/v1/analytics/top-links?limit=${limit}${
        status && status !== "all" ? `&status=${encodeURIComponent(status)}` : ""
      }`,
      { method: "GET" }
    ),
  getTrafficSources: (period = "30d", filters = {}) =>
    request(
      `/api/v1/analytics/sources?${buildAnalyticsQuery({ period, ...filters })}`,
      { method: "GET" }
    ),
  getDeviceAnalytics: (period = "30d", filters = {}) =>
    request(
      `/api/v1/analytics/devices?${buildAnalyticsQuery({ period, ...filters })}`,
      { method: "GET" }
    ),
  getCountryAnalytics: (period = "30d", filters = {}) =>
    request(
      `/api/v1/analytics/countries?${buildAnalyticsQuery({ period, ...filters })}`,
      { method: "GET" }
    ),
  getLinkAnalytics: (shortCode, period = "30d") =>
    request(`/api/v1/analytics/links/${encodeURIComponent(shortCode)}?period=${encodeURIComponent(period)}`, {
      method: "GET",
    }),
};

// ── Admin Endpoints ───────────────────────────────────────────────────────
export const adminApi = {
  getPlatformAnalytics: (period = "30d") =>
    request(`/api/v1/admin/analytics?period=${encodeURIComponent(period)}`, { method: "GET" }),
  listUsers: () => request("/api/v1/admin/users", { method: "GET" }),
  getUserDetail: (id, period = "30d") =>
    request(
      `/api/v1/admin/users/${encodeURIComponent(id)}${
        period ? `?period=${encodeURIComponent(period)}` : ""
      }`,
      { method: "GET" }
    ),
  deactivateUser: (id) =>
    request(`/api/v1/admin/users/${encodeURIComponent(id)}/deactivate`, { method: "PATCH" }),
  banUser: (id, payload) =>
    request(`/api/v1/admin/users/${encodeURIComponent(id)}/ban`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  unbanUser: (id) =>
    request(`/api/v1/admin/users/${encodeURIComponent(id)}/unban`, { method: "PATCH" }),
  listUrls: () => request("/api/v1/admin/urls", { method: "GET" }),
  deactivateUrl: (id, payload = {}) =>
    request(`/api/v1/admin/urls/${encodeURIComponent(id)}/deactivate`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listReports: (status) =>
    request(
      `/api/v1/admin/reports${status ? `?status=${encodeURIComponent(status)}` : ""}`,
      { method: "GET" }
    ),
  reviewReport: (id, payload) =>
    request(`/api/v1/admin/reports/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  // ── Moderation ────────────────────────────────────────────────────────
  getReportDetail: (id) =>
    request(`/api/v1/admin/reports/${encodeURIComponent(id)}/detail`, { method: "GET" }),
  sendWarning: (id, payload) =>
    request(`/api/v1/admin/reports/${encodeURIComponent(id)}/warn`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deactivateAndNotifyReport: (id, payload) =>
    request(`/api/v1/admin/reports/${encodeURIComponent(id)}/deactivate`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  banAccountFromReport: (id, payload) =>
    request(`/api/v1/admin/reports/${encodeURIComponent(id)}/ban`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getReportHistory: (id) =>
    request(`/api/v1/admin/reports/${encodeURIComponent(id)}/history`, { method: "GET" }),
  resolveAction: (actionId, payload) =>
    request(`/api/v1/admin/moderation/${encodeURIComponent(actionId)}/resolve`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // ── Customer Activity ─────────────────────────────────────────────────
  getActivityOverview: (period) =>
    request(`/api/v1/admin/activity/overview${period ? `?period=${encodeURIComponent(period)}` : ""}`, { method: "GET" }),
  getActivityTrend: (period) =>
    request(`/api/v1/admin/activity/trend${period ? `?period=${encodeURIComponent(period)}` : ""}`, { method: "GET" }),
  getActivityBreakdown: (period) =>
    request(`/api/v1/admin/activity/breakdown${period ? `?period=${encodeURIComponent(period)}` : ""}`, { method: "GET" }),
  getRecentActivity: (limit = 10) =>
    request(`/api/v1/admin/activity/recent?limit=${limit}`, { method: "GET" }),
  getActivityExplorer: ({ page = 1, limit = 20, category, search, period } = {}) => {
    const params = new URLSearchParams({ page, limit });
    if (category) params.set("category", category);
    if (search) params.set("search", search);
    if (period) params.set("period", period);
    return request(`/api/v1/admin/activity/explorer?${params.toString()}`, { method: "GET" });
  },
  getUserActivity: (userId, { page = 1, limit = 20 } = {}) =>
    request(`/api/v1/admin/users/${encodeURIComponent(userId)}/activity?page=${page}&limit=${limit}`, { method: "GET" }),
};

// ── Notification Endpoints ────────────────────────────────────────────────
export const notificationApi = {
  getAll: (options = {}) => {
    const opts = typeof options === "number" ? { limit: options } : options || {};
    const params = new URLSearchParams({ limit: String(opts.limit ?? 50) });
    if (opts.offset) params.set("offset", String(opts.offset));
    if (opts.unreadOnly) params.set("unreadOnly", "true");
    return request(`/api/v1/notifications?${params.toString()}`, { method: "GET" });
  },
  getById: (id) =>
    request(`/api/v1/notifications/${encodeURIComponent(id)}`, { method: "GET" }),
  getUnreadCount: () =>
    request("/api/v1/notifications/unread-count", { method: "GET" }),
  markAsRead: (id) =>
    request(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }),
  markAllAsRead: () =>
    request("/api/v1/notifications/read-all", { method: "PATCH" }),
  getWarnings: () =>
    request("/api/v1/notifications/warnings", { method: "GET" }),
};

// ── Public Endpoints ──────────────────────────────────────────────────────
export const publicApi = {
  getHealth: () => request("/health", { method: "GET" }),
  getLinkPreview: (code) => request(`/${encodeURIComponent(code)}+`, { method: "GET" }),
  submitAbuseReport: (payload) =>
    request("/api/v1/abuse/reports", { method: "POST", body: JSON.stringify(payload) }),
};

