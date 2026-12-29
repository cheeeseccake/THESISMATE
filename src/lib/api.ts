import { auth } from './firebase';

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiPostJson<T>(url: string, body: unknown, _attempt = 0): Promise<T> {
  const authHeader = await getBearerHeader();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify(body),
  });

  const rawText = await res.text().catch(() => '');
  let data: { error?: unknown } = {};
  try {
    data = JSON.parse(rawText || '{}') as { error?: unknown };
  } catch {
    data = {};
  }

  if (!res.ok) {
    if (typeof data?.error === 'string') {
      throw new Error(data.error);
    }
    // Retry once automatically when the preview proxy returns a transient non-JSON 502/503 during a server restart
    if ((res.status === 502 || res.status === 503) && _attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      return apiPostJson<T>(url, body, 1);
    }
    if (res.status === 404) {
      throw new Error(`Upload/API endpoint not found (404) at ${url}. Ensure the backend API server or Vercel serverless function is deployed.`);
    }
    if (res.status === 413) {
      throw new Error('Request payload is too large for this host (HTTP 413). Try a smaller file or run on the full Node server.');
    }
    if (res.status === 502 || res.status === 503) {
      throw new Error('The server was restarting or temporarily unreachable (502 Bad Gateway). Wait a few seconds and try again.');
    }
    if (res.status === 504) {
      throw new Error('AI analysis timed out on the server (HTTP 504). Please try again with a smaller document or excerpt.');
    }
    const snippet = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
    throw new Error(snippet ? `Request failed (${res.status}): ${snippet}` : `Request failed (${res.status})`);
  }
  return data as T;
}

export interface UploadProgressCallbacks {
  onUploadProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void;
  onUploadComplete?: () => void;
}

export async function apiPostFormData<T>(
  url: string,
  formData: FormData,
  callbacks?: UploadProgressCallbacks,
): Promise<T> {
  const authHeader = await getBearerHeader();

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    Object.entries(authHeader).forEach(([key, value]) => {
      xhr.setRequestHeader(key, value);
    });

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        callbacks?.onUploadProgress?.(pct, event.loaded, event.total);
      }
    };

    xhr.upload.onload = () => {
      callbacks?.onUploadComplete?.();
    };

    xhr.onerror = () => {
      reject(new Error('Network error during upload. Check your connection and try again.'));
    };

    xhr.onload = () => {
      let data: { error?: unknown } = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as { error?: unknown };
      } catch {
        data = {};
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
        return;
      }

      if (typeof data?.error === 'string') {
        reject(new Error(data.error));
        return;
      }
      if (xhr.status === 404) {
        reject(new Error(`Upload endpoint not found (404) at ${url}. Ensure the backend API routes are deployed on this host.`));
        return;
      }
      if (xhr.status === 413) {
        reject(new Error('This file exceeds the hosting platform request size limit (HTTP 413 — e.g., 4.5 MB on Vercel serverless functions).'));
        return;
      }
      if (xhr.status === 504) {
        reject(new Error('Upload succeeded, but AI processing timed out on the server (HTTP 504). Try a shorter PDF or fewer pages.'));
        return;
      }
      reject(new Error(`Upload failed (${xhr.status})`));
    };

    xhr.send(formData);
  });
}
