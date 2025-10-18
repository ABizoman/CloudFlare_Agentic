const API_BASE =
  process.env.NEXT_PUBLIC_WORKER_BASE?.replace(/\/$/, "") ?? "/api";

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const details = await response.text();
    throw new Error(
      `Worker request failed: ${response.status} ${response.statusText} - ${details}`
    );
  }

  return response.json() as Promise<T>;
}

export async function workerFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const url = `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const response = await fetch(url, init);
  return handleResponse<T>(response);
}
