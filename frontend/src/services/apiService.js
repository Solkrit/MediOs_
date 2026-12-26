const configured = import.meta.env?.VITE_API_BASE_URL;
export const API_BASE_URL = (configured || (import.meta.env?.DEV ? "http://localhost:3000" : "")).replace(/\/$/, "");
export class ApiError extends Error {
  constructor(message, status = 0, details = null) { super(message); this.status = status; this.details = details; }
}
export async function requestJson(path, { method = "GET", body, token } = {}) {
  if (!API_BASE_URL) throw new ApiError("The API address is not configured. Contact your administrator.");
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method, signal: AbortSignal.timeout(15000),
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch { throw new ApiError("Cannot reach the server. Check your connection and try again."); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(data?.message) ? data.message.join(" ") : data?.message;
    const details = data?.code === 'PRESCRIPTION_SAFETY_BLOCKED' ? { code: data.code, findings: (Array.isArray(data.findings) ? data.findings : []).map(finding => ({ summary: String(finding.summary || ''), severity: String(finding.severity || '') })) } : null;
    throw new ApiError(response.status >= 500 ? "The server is unavailable. Please try again later." : message || `Request failed (${response.status}).`, response.status, details);
  }
  return data;
}
