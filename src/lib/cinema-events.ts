'use client';

export interface QuickViewPayload {
  id: string;
  kind: 'movie' | 'tv';
  title: string;
  poster?: string;
  rate?: string;
  year?: string;
  subtitle?: string;
  isBangumi?: boolean;
  /** 可选：来自「今晚看什么」影院随机挑片的候选池，传入后弹窗支持一键「换一部」 */
  rerollPool?: QuickViewPayload[];
}

export const SPOTLIGHT_OPEN_EVENT = 'lunatv:open-spotlight';
export const QUICKVIEW_OPEN_EVENT = 'lunatv:open-quickview';
export const ROULETTE_OPEN_EVENT = 'lunatv:open-roulette';

export function openSpotlightSearch() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SPOTLIGHT_OPEN_EVENT));
}

export function openQuickView(payload: QuickViewPayload) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<QuickViewPayload>(QUICKVIEW_OPEN_EVENT, {
      detail: payload,
    })
  );
}

/**
 * 呼出「今晚看什么」高分随心挑片；若传入自定义候选池则即时抽取，否则由弹窗自动拉取豆瓣高分池
 */
export function openCinemaRoulette(pool?: QuickViewPayload[]) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ pool?: QuickViewPayload[] }>(ROULETTE_OPEN_EVENT, {
      detail: { pool },
    })
  );
}
