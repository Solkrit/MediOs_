import { API_BASE_URL, ApiError } from './apiService.js';

const abortReason = signal => signal?.reason || new DOMException('Cancelled', 'AbortError');
function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortReason(signal)); return; }
    const cancel = () => { clearTimeout(timer); reject(abortReason(signal)); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, ms);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

// Dependency injection keeps deadline/retry tests deterministic without waiting
// two minutes. Only the public, read-only health endpoint may be retried.
export function createServerReadiness({ fetcher = (...args) => fetch(...args), now = () => Date.now(), sleep = pause } = {}) {
  return async function waitForServerReady({ signal } = {}) {
    if (!API_BASE_URL) throw new ApiError('The API address is not configured. Contact your administrator.');
    const deadline = now() + 120000;
    while (now() < deadline) {
      if (signal?.aborted) throw abortReason(signal);
      const attempt = new AbortController();
      const cancel = () => attempt.abort(abortReason(signal));
      signal?.addEventListener('abort', cancel, { once: true });
      const timer = setTimeout(() => attempt.abort(), Math.min(15000, deadline - now()));
      try {
        const response = await fetcher(`${API_BASE_URL}/health`, { method: 'GET', cache: 'no-store', signal: attempt.signal });
        if (response.ok) {
          let health;
          // A host's startup page can be HTML even at the health URL. It is
          // never readiness; keep waiting within the same overall deadline.
          try { health = await response.json(); } catch { health = null; }
          if (health?.status === 'ok' && health?.database === 'up') {
            if (signal?.aborted) throw abortReason(signal);
            if (now() < deadline) return;
          }
        } else if (response.status < 500 && response.status !== 408) {
          throw new ApiError('The server readiness check failed. Check the API address and server configuration.', response.status);
        }
      } catch (error) {
        if (signal?.aborted) throw abortReason(signal);
        if (error instanceof ApiError && error.status > 0 && error.status < 500) throw error;
        // Network errors, request timeouts and 5xx can occur during startup.
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
      }
      const remaining = deadline - now();
      if (remaining > 0) await sleep(Math.min(2000, remaining), signal);
    }
    throw new ApiError('The server is taking too long to start. Please try signing in again.', 503);
  };
}

export const waitForServerReady = createServerReadiness();
