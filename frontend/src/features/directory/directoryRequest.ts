export async function directoryRequest<T>(url: string, signal?: AbortSignal, body?: object, headers?: Record<string, string>, method = 'PUT'): Promise<T> {
  const response = await fetch(url, body ? {
    method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  } : { signal })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(Object.values(data.errors ?? {}).flat().join(' ') || data.message || data.detail ||
      (response.status === 403 ? 'You do not have permission for this action.' : `Request failed (${response.status}).`))
  }
  return response.status === 204 ? undefined as T : response.json()
}

