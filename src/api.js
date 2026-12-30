export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  "https://usama-lahori-backend-f09m.onrender.com"
).replace(/\/+$/, "");
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
export function makeApi(token, onUnauthorized) {
  return async (path, { method = "GET", body, query } = {}) => {
    const qs = Object.entries(query || {})
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(
        ([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v)),
      )
      .join("&");
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const headers = {
      Accept: "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
    };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(API_URL + path + (qs ? "?" + qs : ""), {
        method,
        headers,
        body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
        signal: controller.signal,
      });
      const raw = await res.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = { message: raw.slice(0, 180) };
      }
      if (res.status === 401 && token) onUnauthorized?.();
      if (!res.ok || data?.success === false)
        throw new ApiError(
          data?.message || "Request failed (" + res.status + ")",
          res.status,
        );
      return data;
    } catch (e) {
      if (e.name === "AbortError")
        throw new ApiError(
          "Server took too long. Please retry after checking your connection.",
          0,
        );
      if (e instanceof ApiError) throw e;
      throw new ApiError(
        "Unable to connect to the POS server. Check your internet connection.",
        0,
      );
    } finally {
      clearTimeout(timeout);
    }
  };
}
export const publicApi = makeApi();
export const routes = {
  groups: { path: "/menu/categery", key: "menuGroups" },
  items: { path: "/menu/item", key: "menuItems" },
  deals: { path: "/deal", key: "deals" },
  tables: { path: "/table", key: "tables" },
  inventory: { path: "/inventery", key: "inventoryItems" },
  orders: { path: "/order", key: "orders" },
  payments: { path: "/payment", key: "payments" },
  users: { path: "/user", key: "users" },
};
export async function list(api, kind, businessId, filters = {}) {
  const r = routes[kind];
  const data = await api(r.path + (kind === "users" ? "/all" : "/get/all"), {
    query: { businessId, ...filters },
  });
  return Array.isArray(data[r.key]) ? data[r.key] : [];
}
export function formWithImage(body, image) {
  if (!image?.uri) return body;
  const f = new FormData();
  Object.entries(body).forEach(([k, v]) => {
    if (v !== null && v !== undefined)
      f.append(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  });
  f.append("image", {
    uri: image.uri,
    name: image.fileName || "photo.jpg",
    type: image.mimeType || "image/jpeg",
  });
  return f;
}
