// Calls to the HMS server's JSON API (same origin, session cookie).

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type User = {id: number; username: string; name: string; role: string; doc?: string | null; active: boolean; lastLogin: number | null; created: number};

export async function api<T>(path: string, opts: {method?: string; body?: unknown} = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      headers: {'X-HMS': '1', ...(opts.body !== undefined ? {'Content-Type': 'application/json'} : {})},
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as {error?: string}).error || res.statusText);
  return data as T;
}
