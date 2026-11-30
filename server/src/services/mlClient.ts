const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';

export interface MlHealthResponse {
  status: string;
  modelTrained: boolean;
}

async function requestMl<T>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  timeoutMs = 12000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${ML_SERVICE_URL}${path}`, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`ML service ${path} failed (${res.status}): ${detail}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const mlClient = {
  health: () => requestMl<MlHealthResponse>('GET', '/health', undefined, 3000),
  train: (payload: unknown) => requestMl<any>('POST', '/train', payload, 30000),
  predict: (payload: unknown) => requestMl<any>('POST', '/predict', payload, 10000),
  evaluate: (payload: unknown) => requestMl<any>('POST', '/evaluate', payload, 15000),
};
