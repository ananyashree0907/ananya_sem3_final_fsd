import axios from "axios";

export const TOKEN_KEY = "opportrack_token";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || "";
    const isAuthAttempt = url.includes("/auth/login") || url.includes("/auth/register") || url.includes("/auth/google");
    if (status === 401 && !isAuthAttempt && localStorage.getItem(TOKEN_KEY)) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new CustomEvent("opportrack:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  const data = error?.response?.data;
  if (data?.error?.message) {
    const details = data.error.details;
    if (Array.isArray(details) && details.length > 0) {
      return `${data.error.message} ${details[0]?.message || ""}`.trim();
    }
    return data.error.message;
  }
  if (error?.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (error?.message === "Network Error") return "Cannot reach the server. Is the backend running?";
  return fallback;
}

export default api;
