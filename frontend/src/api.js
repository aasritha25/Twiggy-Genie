const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== "undefined" && window.location.hostname.endsWith("onrender.com")
    ? "https://twiggy-genie-81sn.onrender.com"
    : "http://localhost:8000");

export function getToken() {
  return localStorage.getItem("twiggy_token") || "";
}

export function setToken(token) {
  if (token) {
    localStorage.setItem("twiggy_token", token);
  } else {
    localStorage.removeItem("twiggy_token");
  }
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || data.error || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  if (res.status === 204) return null;
  return res.json();
}

export { API_BASE };
