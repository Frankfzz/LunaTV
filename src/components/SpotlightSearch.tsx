'use client';

import he from 'he';
import {
  ArrowRight,
  Bookmark,
  Cat,
  Clock,
  Film,
  History,
  Play,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { openCinemaRoulette, SPOTLIGHT_OPEN_EVENT } from '@/lib/cinema-events';
import type { Favorite, PlayRecord } from '@/lib/db.client';
import {
  addSearchHistory,
  clearSearchHistory,
  deleteSearchHistory,
  getAllFavorites,
  getAllPlayRecords,
  getSearchHistory,
} from '@/lib/db.client';
import { upgradeDoubanImageToHD } from '@/lib/douban.client';
import { processImageUrl } from '@/lib/utils';

type SpotlightEntry =
  | { kind: 'search'; query: string }
  | { kind: 'suggestion'; text: string }
  | { kind: 'playrecord'; record: PlayRecord & { key: string } }
  | { kind: 'favorite'; fav: Favorite & { key: string } };

function parseStorageKey(key: string) {
  const idx = key.indexOf('+');
  return {
    source: key.slice(0, idx),
    id: key.slice(idx + 1),
  };
}

function dedupePlayRecords(records: Record<string, PlayRecord>) {
  const sorted = Object.entries(records)
    .map(([key, rec]) => ({ ...rec, key }))
    .sort((a, b) => b.save_time - a.save_time);

  const seen = new Set<string>();
  const unique: Array<PlayRecord & { key: string }> = [];
  for (const rec of sorted) {
    const norm = he
      .decode(rec.title || '')
      .trim()
      .toLowerCase();
    if (!seen.has(norm)) {
      seen.add(norm);
      unique.push(rec);
    }
  }
  return unique;
}

export default function SpotlightSearch() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [playRecords, setPlayRecords] = useState<
    Array<PlayRecord & { key: string }>
  >([]);
  const [favorites, setFavorites] = useState<Array<Favorite & { key: string }>>(
    []
  );
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const openModal = useCallback(() => {
    setIsOpen(true);
    setActiveIndex(0);
  }, []);

  const closeModal = useCallback(() => {
    setIsOpen(false);
    setQuery('');
    setSuggestions([]);
    setActiveIndex(0);
  }, []);

  // 全局 Cmd+K / Ctrl+K 快捷键与自定义事件监听
  useEffect(() => {
    const handleOpenEvent = () => openModal();
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => {
          if (prev) {
            setQuery('');
            setSuggestions([]);
            return false;
          }
          setActiveIndex(0);
          return true;
        });
        return;
      }
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        closeModal();
      }
    };

    window.addEventListener(SPOTLIGHT_OPEN_EVENT, handleOpenEvent);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener(SPOTLIGHT_OPEN_EVENT, handleOpenEvent);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, openModal, closeModal]);

  // 打开时加载本地数据并自动聚焦输入框
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    let cancelled = false;
    Promise.allSettled([
      getSearchHistory(),
      getAllPlayRecords(),
      getAllFavorites(),
    ]).then(([histRes, recRes, favRes]) => {
      if (cancelled) return;
      if (histRes.status === 'fulfilled') setHistory(histRes.value || []);
      if (recRes.status === 'fulfilled') {
        setPlayRecords(dedupePlayRecords(recRes.value || {}));
      }
      if (favRes.status === 'fulfilled') {
        const list = Object.entries(favRes.value || {})
          .map(([key, fav]) => ({ ...fav, key }))
          .sort((a, b) => b.save_time - a.save_time);
        setFavorites(list);
      }
    });

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // 实时联想词防抖拉取
  useEffect(() => {
    if (!isOpen) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      setActiveIndex(0);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoadingSuggestions(true);
      try {
        const res = await fetch(
          `/api/search/suggestions?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = await res.json();
          const list: string[] = Array.isArray(data?.suggestions)
            ? data.suggestions
                .map((s: { text?: string }) => s?.text)
                .filter(Boolean)
                .slice(0, 6)
            : [];
          setSuggestions(list);
        }
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      }
    }, 180);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, isOpen]);

  // 本地匹配的观看记录与片单
  const matchedLocal = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { records: [], favs: [] };

    const records = playRecords
      .filter((r) =>
        he
          .decode(r.title || '')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 3);
    const seenTitles = new Set(
      records.map((r) => he.decode(r.title || '').toLowerCase())
    );
    const favs = favorites
      .filter((f) => {
        const t = he.decode(f.title || '').toLowerCase();
        return t.includes(q) && !seenTitles.has(t);
      })
      .slice(0, 3);
    return { records, favs };
  }, [query, playRecords, favorites]);

  // 键盘可选项扁平列表
  const entries = useMemo<SpotlightEntry[]>(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const list: SpotlightEntry[] = [{ kind: 'search', query: trimmed }];
    matchedLocal.records.forEach((record) =>
      list.push({ kind: 'playrecord', record })
    );
    matchedLocal.favs.forEach((fav) => list.push({ kind: 'favorite', fav }));
    suggestions.forEach((text) => {
      if (text.toLowerCase() !== trimmed.toLowerCase()) {
        list.push({ kind: 'suggestion', text });
      }
    });
    return list;
  }, [query, matchedLocal, suggestions]);

  useEffect(() => {
    setActiveIndex(0);
  }, [entries.length]);

  const executeSearch = useCallback(
    (keyword: string) => {
      const cleaned = keyword.trim();
      if (!cleaned) return;
      addSearchHistory(cleaned).catch(() => undefined);
      closeModal();
      router.push(`/search?q=${encodeURIComponent(cleaned)}`);
    },
    [closeModal, router]
  );

  const openPlayRecord = useCallback(
    (record: PlayRecord & { key: string }) => {
      const { source, id } = parseStorageKey(record.key);
      const params = new URLSearchParams({
        source,
        id,
        title: record.title,
        ...(record.year ? { year: record.year } : {}),
        ...(record.search_title ? { stitle: record.search_title } : {}),
        ...(record.total_episodes > 1 ? { stype: 'tv' } : {}),
      });
      closeModal();
      router.push(`/play?${params.toString()}`);
    },
    [closeModal, router]
  );

  const openFavorite = useCallback(
    (fav: Favorite & { key: string }) => {
      const { source, id } = parseStorageKey(fav.key);
      const params = new URLSearchParams({
        source,
        id,
        title: fav.title,
        ...(fav.year ? { year: fav.year } : {}),
        ...(fav.search_title ? { stitle: fav.search_title } : {}),
        ...(fav.total_episodes > 1 ? { stype: 'tv' } : {}),
      });
      closeModal();
      router.push(`/play?${params.toString()}`);
    },
    [closeModal, router]
  );

  const handleSelectEntry = useCallback(
    (entry: SpotlightEntry) => {
      if (entry.kind === 'search') {
        executeSearch(entry.query);
      } else if (entry.kind === 'suggestion') {
        executeSearch(entry.text);
      } else if (entry.kind === 'playrecord') {
        openPlayRecord(entry.record);
      } else if (entry.kind === 'favorite') {
        openFavorite(entry.fav);
      }
    },
    [executeSearch, openPlayRecord, openFavorite]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (entries.length > 0) {
        setActiveIndex((prev) => (prev + 1) % entries.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (entries.length > 0) {
        setActiveIndex((prev) => (prev - 1 + entries.length) % entries.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (entries[activeIndex]) {
        handleSelectEntry(entries[activeIndex]);
      } else if (query.trim()) {
        executeSearch(query);
      }
    }
  };

  if (!isOpen) return null;

  const trimmedQuery = query.trim();

  return (
    <div
      className='fixed inset-0 z-[900] flex items-start justify-center px-3 sm:px-6 pt-[8vh] sm:pt-[11vh]'
      role='dialog'
      aria-modal='true'
      aria-label='快速搜索'
    >
      {/* 背景毛玻璃遮罩 */}
      <div
        className='fixed inset-0 bg-black/70 backdrop-blur-md transition-opacity'
        onClick={closeModal}
      />

      {/* 旗舰命令面板主体 */}
      <div className='relative z-10 w-full max-w-2xl rounded-2xl overflow-hidden bg-white/95 dark:bg-[#161619]/96 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.09] shadow-[0_32px_96px_rgba(0,0,0,0.8)] animate-cinema-fade'>
        {/* 顶部极细高光线 */}
        <div className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent' />

        {/* 搜索输入框 */}
        <div className='flex items-center gap-3 px-4 sm:px-5 h-14 sm:h-16 border-b border-black/[0.06] dark:border-white/[0.07]'>
          <Search className='w-5 h-5 text-gray-400 dark:text-white/45 flex-shrink-0' />
          <input
            ref={inputRef}
            type='text'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder='搜索影片、剧集、动漫、导演或演员...'
            className='flex-1 bg-transparent text-base sm:text-[17px] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-white/35 focus:outline-none'
          />
          {loadingSuggestions && (
            <div className='w-4 h-4 rounded-full border-2 border-white/20 border-t-[#E50914] animate-spin flex-shrink-0' />
          )}
          {query && (
            <button
              type='button'
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label='清除输入'
              className='w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-black/5 dark:text-white/45 dark:hover:text-white dark:hover:bg-white/10 transition-colors'
            >
              <X className='w-4 h-4' />
            </button>
          )}
          <button
            type='button'
            onClick={closeModal}
            className='hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-black/5 dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/10 text-[11px] font-medium text-gray-500 dark:text-white/50 hover:text-gray-800 dark:hover:text-white transition-colors'
          >
            ESC
          </button>
        </div>

        {/* 内容区 */}
        <div className='max-h-[66vh] overflow-y-auto p-3 sm:p-4 space-y-5'>
          {trimmedQuery ? (
            <div className='space-y-1'>
              {entries.map((entry, idx) => {
                const isSelected = idx === activeIndex;
                const rowClass = `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all ${
                  isSelected
                    ? 'bg-black/[0.06] dark:bg-white/[0.09] text-gray-900 dark:text-white'
                    : 'text-gray-700 dark:text-white/80 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                }`;

                if (entry.kind === 'search') {
                  return (
                    <button
                      key='primary-search'
                      type='button'
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectEntry(entry)}
                      className={rowClass}
                    >
                      <div className='w-8 h-8 rounded-lg bg-[#E50914] text-white flex items-center justify-center flex-shrink-0 shadow-sm'>
                        <Search className='w-4 h-4' />
                      </div>
                      <div className='flex-1 min-w-0'>
                        <p className='text-sm font-semibold truncate'>
                          全网聚合搜索「{entry.query}」
                        </p>
                        <p className='text-[11px] text-gray-500 dark:text-white/45'>
                          按回车立即检索所有高清播放源
                        </p>
                      </div>
                      <ArrowRight className='w-4 h-4 text-gray-400 dark:text-white/40 flex-shrink-0' />
                    </button>
                  );
                }

                if (entry.kind === 'playrecord') {
                  const rec = entry.record;
                  const titleText = he.decode(rec.title || '');
                  const pct =
                    rec.total_time > 0
                      ? Math.min(
                          100,
                          Math.round((rec.play_time / rec.total_time) * 100)
                        )
                      : 0;
                  return (
                    <button
                      key={`rec-${rec.key}`}
                      type='button'
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectEntry(entry)}
                      className={rowClass}
                    >
                      <div className='w-8 h-11 rounded overflow-hidden bg-[#222226] flex-shrink-0 ring-1 ring-white/10'>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={processImageUrl(
                            upgradeDoubanImageToHD(rec.cover)
                          )}
                          alt={titleText}
                          referrerPolicy='no-referrer'
                          className='w-full h-full object-cover'
                        />
                      </div>
                      <div className='flex-1 min-w-0'>
                        <p className='text-sm font-medium truncate'>
                          {titleText}
                        </p>
                        <p className='text-[11px] text-gray-500 dark:text-white/45 flex items-center gap-2'>
                          <span>继续观看</span>
                          {rec.total_episodes > 1 && (
                            <span>第 {rec.index} 集</span>
                          )}
                          {pct > 0 && <span>· 已看 {pct}%</span>}
                        </p>
                      </div>
                      <span className='inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10 text-[11px] font-semibold text-gray-700 dark:text-white/90'>
                        <Play className='w-3 h-3 fill-current' />
                        续播
                      </span>
                    </button>
                  );
                }

                if (entry.kind === 'favorite') {
                  const fav = entry.fav;
                  const titleText = he.decode(fav.title || '');
                  return (
                    <button
                      key={`fav-${fav.key}`}
                      type='button'
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectEntry(entry)}
                      className={rowClass}
                    >
                      <div className='w-8 h-11 rounded overflow-hidden bg-[#222226] flex-shrink-0 ring-1 ring-white/10'>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={processImageUrl(
                            upgradeDoubanImageToHD(fav.cover)
                          )}
                          alt={titleText}
                          referrerPolicy='no-referrer'
                          className='w-full h-full object-cover'
                        />
                      </div>
                      <div className='flex-1 min-w-0'>
                        <p className='text-sm font-medium truncate'>
                          {titleText}
                        </p>
                        <p className='text-[11px] text-gray-500 dark:text-white/45'>
                          我的片单 {fav.year ? `· ${fav.year}` : ''}
                        </p>
                      </div>
                      <Bookmark className='w-4 h-4 text-[#E50914] flex-shrink-0' />
                    </button>
                  );
                }

                return (
                  <button
                    key={`sug-${entry.text}`}
                    type='button'
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelectEntry(entry)}
                    className={rowClass}
                  >
                    <Sparkles className='w-4 h-4 text-gray-400 dark:text-white/35 flex-shrink-0 ml-2 mr-1' />
                    <span className='flex-1 text-sm truncate'>
                      {entry.text}
                    </span>
                    <ArrowRight className='w-3.5 h-3.5 text-gray-400 dark:text-white/30 flex-shrink-0' />
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* 最近搜索 */}
              {history.length > 0 && (
                <div>
                  <div className='flex items-center justify-between px-1 mb-2.5'>
                    <span className='text-[11px] font-semibold tracking-wider uppercase text-gray-400 dark:text-white/40 flex items-center gap-1.5'>
                      <History className='w-3.5 h-3.5' />
                      最近搜索
                    </span>
                    <button
                      type='button'
                      onClick={async () => {
                        await clearSearchHistory();
                        setHistory([]);
                      }}
                      className='text-[11px] text-gray-400 hover:text-[#E50914] dark:text-white/40 dark:hover:text-white transition-colors'
                    >
                      清空
                    </button>
                  </div>
                  <div className='flex flex-wrap gap-2 px-1'>
                    {history.slice(0, 10).map((item) => (
                      <div
                        key={item}
                        className='group inline-flex items-center rounded-full bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.05] dark:border-white/[0.07] transition-colors'
                      >
                        <button
                          type='button'
                          onClick={() => executeSearch(item)}
                          className='pl-3 pr-1.5 py-1.5 text-xs font-medium text-gray-700 dark:text-white/80 hover:text-gray-900 dark:hover:text-white'
                        >
                          {item}
                        </button>
                        <button
                          type='button'
                          aria-label={`移除 ${item}`}
                          onClick={async (e) => {
                            e.stopPropagation();
                            await deleteSearchHistory(item);
                            setHistory((prev) =>
                              prev.filter((h) => h !== item)
                            );
                          }}
                          className='pr-2 pl-0.5 py-1.5 text-gray-400 hover:text-[#E50914] dark:text-white/30 dark:hover:text-white transition-colors'
                        >
                          <Trash2 className='w-3 h-3' />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 继续观看快捷续播 */}
              {playRecords.length > 0 && (
                <div>
                  <div className='px-1 mb-2.5'>
                    <span className='text-[11px] font-semibold tracking-wider uppercase text-gray-400 dark:text-white/40 flex items-center gap-1.5'>
                      <Clock className='w-3.5 h-3.5' />
                      快捷续播
                    </span>
                  </div>
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
                    {playRecords.slice(0, 4).map((rec) => {
                      const titleText = he.decode(rec.title || '');
                      const pct =
                        rec.total_time > 0
                          ? Math.min(
                              100,
                              Math.max(
                                2,
                                Math.round(
                                  (rec.play_time / rec.total_time) * 100
                                )
                              )
                            )
                          : 0;
                      return (
                        <button
                          key={rec.key}
                          type='button'
                          onClick={() => openPlayRecord(rec)}
                          className='group relative flex items-center gap-3 p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] border border-black/[0.05] dark:border-white/[0.06] text-left transition-all overflow-hidden'
                        >
                          <div className='w-9 h-12 rounded-md overflow-hidden bg-[#222226] flex-shrink-0 ring-1 ring-white/10'>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={processImageUrl(
                                upgradeDoubanImageToHD(rec.cover)
                              )}
                              alt={titleText}
                              referrerPolicy='no-referrer'
                              className='w-full h-full object-cover'
                            />
                          </div>
                          <div className='flex-1 min-w-0'>
                            <p className='text-xs sm:text-[13px] font-semibold text-gray-900 dark:text-white truncate'>
                              {titleText}
                            </p>
                            <p className='text-[11px] text-gray-500 dark:text-white/45 mt-0.5 truncate'>
                              {rec.total_episodes > 1
                                ? `第 ${rec.index} / ${rec.total_episodes} 集`
                                : pct > 0
                                ? `已看 ${pct}%`
                                : '点击继续观看'}
                            </p>
                          </div>
                          <div className='w-7 h-7 rounded-full bg-white/10 group-hover:bg-[#E50914] text-gray-700 dark:text-white/80 group-hover:text-white flex items-center justify-center flex-shrink-0 transition-colors'>
                            <Play className='w-3 h-3 fill-current ml-0.5' />
                          </div>
                          {pct > 0 && (
                            <div className='absolute inset-x-0 bottom-0 h-[2px] bg-white/10'>
                              <div
                                className='h-full bg-[#E50914]'
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 快速直达分类 + 今晚看什么随心挑片 */}
              <div>
                <div className='flex items-center justify-between px-1 mb-2.5'>
                  <span className='text-[11px] font-semibold tracking-wider uppercase text-gray-400 dark:text-white/40'>
                    快速探索
                  </span>
                  <button
                    type='button'
                    onClick={() => {
                      closeModal();
                      openCinemaRoulette();
                    }}
                    className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E50914]/12 hover:bg-[#E50914]/22 border border-[#E50914]/30 text-[11px] font-semibold text-[#E50914] transition-colors'
                  >
                    <Shuffle className='w-3 h-3' />
                    <span>今晚看什么 · 随机挑片</span>
                  </button>
                </div>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-2'>
                  {[
                    {
                      icon: Film,
                      label: '热门电影',
                      href: '/douban?type=movie',
                    },
                    { icon: Tv, label: '热门剧集', href: '/douban?type=tv' },
                    {
                      icon: Cat,
                      label: '新番动漫',
                      href: '/douban?type=anime',
                    },
                    {
                      icon: Bookmark,
                      label: '我的片单',
                      href: '/?tab=favorites',
                    },
                  ].map((item) => (
                    <button
                      key={item.href}
                      type='button'
                      onClick={() => {
                        closeModal();
                        router.push(item.href);
                      }}
                      className='flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.07] dark:hover:bg-white/[0.09] border border-black/[0.05] dark:border-white/[0.06] text-xs font-medium text-gray-700 dark:text-white/80 hover:text-gray-900 dark:hover:text-white transition-all'
                    >
                      <item.icon className='w-4 h-4 text-[#E50914]' />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* 底部键盘提示栏 */}
        <div className='hidden sm:flex items-center justify-between px-5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] bg-black/[0.02] dark:bg-white/[0.02] text-[11px] text-gray-400 dark:text-white/35'>
          <div className='flex items-center gap-4'>
            <span>↑↓ 选择</span>
            <span>↵ 确认</span>
            <span>ESC 关闭</span>
          </div>
          <span>⌘K / Ctrl+K 随时唤起</span>
        </div>
      </div>
    </div>
  );
}
