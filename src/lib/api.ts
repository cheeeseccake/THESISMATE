import { auth } from './firebase';

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiPostJson<T>(url: string, body: unknown): Promise<T> {
  const authHeader = await getBearerHeader();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export async function apiPostFormData<T>(url: string, formData: FormData): Promise<T> {
  const authHeader = await getBearerHeader();
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeader,
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Upload failed (${res.status})`);
  }
  return data as T;
}
