export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type Options = { signal?: AbortSignal };

async function request<T>(method: string, path: string, body?: any, options: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: options.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw new ApiError('Request cancelled.', 499, 'CANCELLED');
    throw new ApiError('Cannot reach the server. Check that the app server is running.', 0, 'NETWORK');
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data?.code || 'ERROR');
  }
  return data as T;
}

export const api = {
  get: <T = any>(path: string, options?: Options) => request<T>('GET', path, undefined, options),
  post: <T = any>(path: string, body?: any, options?: Options) => request<T>('POST', path, body ?? {}, options),
  put: <T = any>(path: string, body?: any, options?: Options) => request<T>('PUT', path, body ?? {}, options),
  patch: <T = any>(path: string, body?: any, options?: Options) => request<T>('PATCH', path, body ?? {}, options),
  del: <T = any>(path: string, body?: any, options?: Options) => request<T>('DELETE', path, body ?? {}, options),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}
