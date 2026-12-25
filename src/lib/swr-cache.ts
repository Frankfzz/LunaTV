'use client';

interface CacheEnvelope<T> {
  data: T;
  ts: number;
}

const PREFIX = 'lunatv_swr_v1_';

/**
 * 读取本地 SWR 缓存（允许在 maxAgeMs 内视为新鲜，同时也支持 stale 兜底首屏 0ms 秒开）
 */
export function readSwrCache<T>(
  key: string,
  maxStaleMs = 24 * 60 * 60 * 1000
): { data: T; ageMs: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.ts !== 'number') return null;
    const ageMs = Date.now() - parsed.ts;
    if (ageMs > maxStaleMs) return null;
    return { data: parsed.data, ageMs };
  } catch {
    return null;
  }
}

export function writeSwrCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CacheEnvelope<T> = { data, ts: Date.now() };
    localStorage.setItem(PREFIX + key, JSON.stringify(payload));
  } catch {
    // 忽略配额满或隐私模式异常
  }
}
