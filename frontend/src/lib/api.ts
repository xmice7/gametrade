export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "/api/v1";

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setInMemoryAccessToken(token: string | null): void {
  inMemoryToken = token;
}

export function getInMemoryAccessToken(): string | null {
  return inMemoryToken;
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok) {
          inMemoryToken = null;
          return null;
        }
        const data = await res.json();
        inMemoryToken = data.access_token || null;
        return inMemoryToken;
      } catch {
        inMemoryToken = null;
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const { skipAuthRefresh, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  if (!headers.has("Content-Type") && rest.body && !(rest.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (inMemoryToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${inMemoryToken}`);
  }

  let res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && !skipAuthRefresh && path !== "/auth/login" && path !== "/auth/refresh") {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      headers.set("Authorization", `Bearer ${newToken}`);
      res = await fetch(`${API_BASE_URL}${path}`, {
        ...rest,
        headers,
        credentials: "include",
      });
    }
  }

  if (!res.ok) {
    let message = `Помилка запиту (${res.status})`;
    let code = "http_error";
    let details: unknown = null;
    try {
      const payload = await res.json();
      if (payload?.error) {
        message = payload.error.message || message;
        code = payload.error.code || code;
        details = payload.error.details ?? null;
      } else if (payload?.detail) {
        message = typeof payload.detail === "string" ? payload.detail : message;
      }
    } catch {
    }
    throw new ApiError(res.status, code, message, details);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}
