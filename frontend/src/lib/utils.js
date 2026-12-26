import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateString) {
  if (!dateString) return "—";
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(d);
  } catch {
    return "—";
  }
}

export function formatDateTime(dateString) {
  if (!dateString) return "—";
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(d);
  } catch {
    return "—";
  }
}

export function formatNumber(num) {
  if (num === undefined || num === null) return "0";
  return new Intl.NumberFormat("en-US").format(Number(num) || 0);
}

/**
 * Derive display status for a short link.
 * Accepts camelCase (user API) or snake_case (admin API) fields.
 * Priority: deactivated > expired > active.
 */
export function linkStatus(link, now = Date.now()) {
  const isActive =
    link?.isActive !== undefined ? !!link.isActive : !!link?.is_active;
  const expiresAt = link?.expiresAt ?? link?.expires_at ?? null;

  if (!isActive) {
    return {
      id: "deactivated",
      label: "Deactivated",
      variant: "neutral",
    };
  }

  if (expiresAt) {
    const expiresMs = new Date(expiresAt).getTime();
    if (!Number.isNaN(expiresMs) && expiresMs <= now) {
      return {
        id: "expired",
        label: "Expired",
        variant: "warning",
      };
    }
  }

  return {
    id: "active",
    label: "Active",
    variant: "success",
  };
}

export function copyToClipboard(text) {
  if (!text) return Promise.reject(new Error("No text to copy"));
  if (navigator?.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    try {
      const el = document.createElement("textarea");
      el.value = text;
      el.setAttribute("readonly", "");
      el.style.position = "absolute";
      el.style.left = "-9999px";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      resolve(true);
    } catch (err) {
      reject(err);
    }
  });
}

