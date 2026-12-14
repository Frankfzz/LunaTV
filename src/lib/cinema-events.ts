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
}

export const SPOTLIGHT_OPEN_EVENT = 'lunatv:open-spotlight';
export const QUICKVIEW_OPEN_EVENT = 'lunatv:open-quickview';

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
