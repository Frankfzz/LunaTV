/* eslint-disable @next/next/no-img-element */

import { AlertCircle, Check, Tv } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { SearchResult } from '@/lib/types';
import { getVideoResolutionFromM3u8 } from '@/lib/utils';

// 解析画质优先级分数
function getQualityRank(quality?: string): number {
  if (!quality) return 0;
  const q = quality.toUpperCase();
  if (q.includes('4K') || q.includes('2160')) return 5;
  if (q.includes('2K') || q.includes('1440')) return 4;
  if (q.includes('1080')) return 3;
  if (q.includes('720')) return 2;
  if (q.includes('480') || q.includes('SD')) return 1;
  return 0;
}

// 解析网速字符串（如 "5.0 MB/s" / "645.0 KB/s"）为 KB/s 数值
function parseSpeedKbps(speed?: string): number {
  if (!speed) return 0;
  const m = speed.match(/([\d.]+)\s*(MB|KB|B)\/s/i);
  if (!m) return 0;
  const val = parseFloat(m[1]);
  if (Number.isNaN(val)) return 0;
  const unit = m[2].toUpperCase();
  if (unit === 'MB') return val * 1024;
  if (unit === 'KB') return val;
  return val / 1024;
}

// 定义视频信息类型
interface VideoInfo {
  quality: string;
  loadSpeed: string;
  pingTime: number;
  hasError?: boolean; // 添加错误状态标识
}

interface EpisodeSelectorProps {
  /** 总集数 */
  totalEpisodes: number;
  /** 剧集标题 */
  episodes_titles: string[];
  /** 每页显示多少集，默认 50 */
  episodesPerPage?: number;
  /** 当前选中的集数（1 开始） */
  value?: number;
  /** 用户点击选集后的回调 */
  onChange?: (episodeNumber: number) => void;
  /** 换源相关 */
  onSourceChange?: (source: string, id: string, title: string) => void;
  currentSource?: string;
  currentId?: string;
  videoTitle?: string;
  videoYear?: string;
  availableSources?: SearchResult[];
  sourceSearchLoading?: boolean;
  sourceSearchError?: string | null;
  /** 预计算的测速结果，避免重复测速 */
  precomputedVideoInfo?: Map<string, VideoInfo>;
  /** 主播放器是否已完成首帧缓冲，避免测速抢占主播放带宽导致卡顿 */
  isMainPlayerReady?: boolean;
}

/**
 * 选集组件，支持分页、自动滚动聚焦当前分页标签，以及换源功能。
 */
const EpisodeSelector: React.FC<EpisodeSelectorProps> = ({
  totalEpisodes,
  episodes_titles,
  episodesPerPage = 50,
  value = 1,
  onChange,
  onSourceChange,
  currentSource,
  currentId,
  videoTitle,
  availableSources = [],
  sourceSearchLoading = false,
  sourceSearchError = null,
  precomputedVideoInfo,
  isMainPlayerReady = true,
}) => {
  const router = useRouter();
  const pageCount = Math.ceil(totalEpisodes / episodesPerPage);

  // 存储每个源的视频信息
  const [videoInfoMap, setVideoInfoMap] = useState<Map<string, VideoInfo>>(
    new Map()
  );
  const [attemptedSources, setAttemptedSources] = useState<Set<string>>(
    new Set()
  );

  // 使用 ref 来避免闭包问题
  const attemptedSourcesRef = useRef<Set<string>>(new Set());
  const videoInfoMapRef = useRef<Map<string, VideoInfo>>(new Map());

  // 同步状态到 ref
  useEffect(() => {
    attemptedSourcesRef.current = attemptedSources;
  }, [attemptedSources]);

  useEffect(() => {
    videoInfoMapRef.current = videoInfoMap;
  }, [videoInfoMap]);

  // 主要的 tab 状态：'episodes' 或 'sources'
  // 当只有一集时默认展示 "换源"，并隐藏 "选集" 标签
  const [activeTab, setActiveTab] = useState<'episodes' | 'sources'>(
    totalEpisodes > 1 ? 'episodes' : 'sources'
  );

  // 当前分页索引（0 开始）
  const initialPage = Math.floor((value - 1) / episodesPerPage);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);

  // 是否倒序显示
  const [descending, setDescending] = useState<boolean>(false);
  // 换源面板是否隐藏测速失败线路
  const [hideFailedSources, setHideFailedSources] = useState<boolean>(false);

  // 根据 descending 状态计算实际显示的分页索引
  const displayPage = useMemo(() => {
    if (descending) {
      return pageCount - 1 - currentPage;
    }
    return currentPage;
  }, [currentPage, descending, pageCount]);

  // 获取视频信息的函数 - 移除 attemptedSources 依赖避免不必要的重新创建
  const getVideoInfo = useCallback(async (source: SearchResult) => {
    const sourceKey = `${source.source}-${source.id}`;

    // 使用 ref 获取最新的状态，避免闭包问题
    if (attemptedSourcesRef.current.has(sourceKey)) {
      return;
    }

    // 获取第一集的URL
    if (!source.episodes || source.episodes.length === 0) {
      return;
    }
    const episodeUrl =
      source.episodes.length > 1 ? source.episodes[1] : source.episodes[0];

    // 标记为已尝试
    setAttemptedSources((prev) => new Set(prev).add(sourceKey));

    try {
      const info = await getVideoResolutionFromM3u8(episodeUrl);
      setVideoInfoMap((prev) => new Map(prev).set(sourceKey, info));
    } catch (error) {
      // 失败时保存错误状态
      setVideoInfoMap((prev) =>
        new Map(prev).set(sourceKey, {
          quality: '错误',
          loadSpeed: '未知',
          pingTime: 0,
          hasError: true,
        })
      );
    }
  }, []);

  // 当有预计算结果时，先合并到videoInfoMap中
  useEffect(() => {
    if (precomputedVideoInfo && precomputedVideoInfo.size > 0) {
      // 原子性地更新两个状态，避免时序问题
      setVideoInfoMap((prev) => {
        const newMap = new Map(prev);
        precomputedVideoInfo.forEach((value, key) => {
          newMap.set(key, value);
        });
        return newMap;
      });

      setAttemptedSources((prev) => {
        const newSet = new Set(prev);
        precomputedVideoInfo.forEach((info, key) => {
          if (!info.hasError) {
            newSet.add(key);
          }
        });
        return newSet;
      });

      // 同步更新 ref，确保 getVideoInfo 能立即看到更新
      precomputedVideoInfo.forEach((info, key) => {
        if (!info.hasError) {
          attemptedSourcesRef.current.add(key);
        }
      });
    }
  }, [precomputedVideoInfo]);

  // 读取本地"优选和测速"开关，默认开启
  const [optimizationEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('enableOptimization');
      if (saved !== null) {
        try {
          return JSON.parse(saved);
        } catch {
          /* ignore */
        }
      }
    }
    return true;
  });

  // 当切换到换源tab且主播放器已完成首帧缓冲后，低并发温和测速（绝不与主播放器争抢带宽）
  useEffect(() => {
    if (
      !optimizationEnabled ||
      !isMainPlayerReady ||
      activeTab !== 'sources' ||
      availableSources.length === 0
    ) {
      return;
    }

    let cancelled = false;
    const startTimer = setTimeout(async () => {
      if (cancelled) return;
      const pendingSources = availableSources
        .filter((source) => {
          const sourceKey = `${source.source}-${source.id}`;
          return !attemptedSourcesRef.current.has(sourceKey);
        })
        .slice(0, 10);

      if (pendingSources.length === 0) return;

      // 严格限制并发为 2，避免占满国内带宽造成主画面卡顿
      const concurrency = 2;
      for (let start = 0; start < pendingSources.length; start += concurrency) {
        if (cancelled) break;
        const batch = pendingSources.slice(start, start + concurrency);
        await Promise.all(batch.map(getVideoInfo));
      }
    }, 600);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
    };
  }, [
    activeTab,
    availableSources,
    getVideoInfo,
    optimizationEnabled,
    isMainPlayerReady,
  ]);

  // 升序分页标签
  const categoriesAsc = useMemo(() => {
    return Array.from({ length: pageCount }, (_, i) => {
      const start = i * episodesPerPage + 1;
      const end = Math.min(start + episodesPerPage - 1, totalEpisodes);
      return { start, end };
    });
  }, [pageCount, episodesPerPage, totalEpisodes]);

  // 根据 descending 状态决定分页标签的排序和内容
  const categories = useMemo(() => {
    if (descending) {
      // 倒序时，label 也倒序显示
      return [...categoriesAsc]
        .reverse()
        .map(({ start, end }) => `${end}-${start}`);
    }
    return categoriesAsc.map(({ start, end }) => `${start}-${end}`);
  }, [categoriesAsc, descending]);

  const categoryContainerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // 添加鼠标悬停状态管理
  const [isCategoryHovered, setIsCategoryHovered] = useState(false);

  // 阻止页面竖向滚动
  const preventPageScroll = useCallback(
    (e: WheelEvent) => {
      if (isCategoryHovered) {
        e.preventDefault();
      }
    },
    [isCategoryHovered]
  );

  // 处理滚轮事件，实现横向滚动
  const handleWheel = useCallback(
    (e: WheelEvent) => {
      if (isCategoryHovered && categoryContainerRef.current) {
        e.preventDefault(); // 阻止默认的竖向滚动

        const container = categoryContainerRef.current;
        const scrollAmount = e.deltaY * 2; // 调整滚动速度

        // 根据滚轮方向进行横向滚动
        container.scrollBy({
          left: scrollAmount,
          behavior: 'smooth',
        });
      }
    },
    [isCategoryHovered]
  );

  // 添加全局wheel事件监听器
  useEffect(() => {
    if (isCategoryHovered) {
      // 鼠标悬停时阻止页面滚动
      document.addEventListener('wheel', preventPageScroll, { passive: false });
      document.addEventListener('wheel', handleWheel, { passive: false });
    } else {
      // 鼠标离开时恢复页面滚动
      document.removeEventListener('wheel', preventPageScroll);
      document.removeEventListener('wheel', handleWheel);
    }

    return () => {
      document.removeEventListener('wheel', preventPageScroll);
      document.removeEventListener('wheel', handleWheel);
    };
  }, [isCategoryHovered, preventPageScroll, handleWheel]);

  // 当分页切换时，将激活的分页标签滚动到视口中间
  useEffect(() => {
    const btn = buttonRefs.current[displayPage];
    const container = categoryContainerRef.current;
    if (btn && container) {
      // 手动计算滚动位置，只滚动分页标签容器
      const containerRect = container.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const scrollLeft = container.scrollLeft;

      // 计算按钮相对于容器的位置
      const btnLeft = btnRect.left - containerRect.left + scrollLeft;
      const btnWidth = btnRect.width;
      const containerWidth = containerRect.width;

      // 计算目标滚动位置，使按钮居中
      const targetScrollLeft = btnLeft - (containerWidth - btnWidth) / 2;

      // 平滑滚动到目标位置
      container.scrollTo({
        left: targetScrollLeft,
        behavior: 'smooth',
      });
    }
  }, [displayPage, pageCount]);

  // 处理换源tab点击，只在点击时才搜索
  const handleSourceTabClick = () => {
    setActiveTab('sources');
  };

  const handleCategoryClick = useCallback(
    (index: number) => {
      if (descending) {
        // 在倒序时，需要将显示索引转换为实际索引
        setCurrentPage(pageCount - 1 - index);
      } else {
        setCurrentPage(index);
      }
    },
    [descending, pageCount]
  );

  const handleEpisodeClick = useCallback(
    (episodeNumber: number) => {
      onChange?.(episodeNumber);
    },
    [onChange]
  );

  const handleSourceClick = useCallback(
    (source: SearchResult) => {
      onSourceChange?.(source.source, source.id, source.title);
    },
    [onSourceChange]
  );

  const currentStart = currentPage * episodesPerPage + 1;
  const currentEnd = Math.min(
    currentStart + episodesPerPage - 1,
    totalEpisodes
  );

  return (
    <div className='h-full rounded-xl bg-white/90 dark:bg-[#18181b] border border-black/[0.06] dark:border-white/[0.07] flex flex-col overflow-hidden shadow-xl'>
      {/* 主要的 Tab 切换 */}
      <div className='flex border-b border-black/[0.06] dark:border-white/[0.07] flex-shrink-0'>
        {totalEpisodes > 1 && (
          <button
            type='button'
            onClick={() => setActiveTab('episodes')}
            className={`relative flex-1 py-3.5 px-4 text-center cursor-pointer transition-colors duration-200 ${
              activeTab === 'episodes'
                ? 'text-sm font-semibold text-gray-900 dark:text-white'
                : 'text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-white/50 dark:hover:text-white'
            }`}
          >
            选集
            {activeTab === 'episodes' && (
              <span className='absolute bottom-0 left-6 right-6 h-[2px] rounded-full bg-[#E50914]' />
            )}
          </button>
        )}
        <button
          type='button'
          onClick={handleSourceTabClick}
          className={`relative flex-1 py-3.5 px-4 text-center cursor-pointer transition-colors duration-200 ${
            activeTab === 'sources'
              ? 'text-sm font-semibold text-gray-900 dark:text-white'
              : 'text-sm font-medium text-gray-500 hover:text-gray-900 dark:text-white/50 dark:hover:text-white'
          }`}
        >
          <span className='inline-flex items-center justify-center gap-1.5'>
            <span>换源</span>
            {availableSources.length > 0 && (
              <span className='text-[11px] font-mono px-1.5 py-0.2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] text-gray-500 dark:text-white/55'>
                {availableSources.length}
              </span>
            )}
          </span>
          {activeTab === 'sources' && (
            <span className='absolute bottom-0 left-6 right-6 h-[2px] rounded-full bg-[#E50914]' />
          )}
        </button>
      </div>

      {/* 选集 Tab 内容 */}
      {activeTab === 'episodes' && (
        <div className='px-4 pt-3 pb-4 flex-1 min-h-0 flex flex-col'>
          {/* 分类标签 */}
          <div className='flex items-center gap-2 mb-3 border-b border-black/[0.06] dark:border-white/[0.07] flex-shrink-0'>
            <div
              className='flex-1 overflow-x-auto scrollbar-hide'
              ref={categoryContainerRef}
              onMouseEnter={() => setIsCategoryHovered(true)}
              onMouseLeave={() => setIsCategoryHovered(false)}
            >
              <div className='flex gap-1.5 min-w-max'>
                {categories.map((label, idx) => {
                  const isActive = idx === displayPage;
                  return (
                    <button
                      key={label}
                      ref={(el) => {
                        buttonRefs.current[idx] = el;
                      }}
                      onClick={() => handleCategoryClick(idx)}
                      className={`px-3 relative py-2 text-xs font-medium transition-colors whitespace-nowrap flex-shrink-0 text-center ${
                        isActive
                          ? 'text-gray-900 dark:text-white font-semibold'
                          : 'text-gray-500 hover:text-gray-900 dark:text-white/50 dark:hover:text-white'
                      }`}
                    >
                      {label}
                      {isActive && (
                        <div className='absolute bottom-0 left-1 right-1 h-0.5 rounded-full bg-[#E50914]' />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {/* 升序/倒序按钮 */}
            <button
              className='flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-black/5 dark:text-white/50 dark:hover:text-white dark:hover:bg-white/[0.08] transition-colors mb-1'
              onClick={() => {
                setDescending((prev) => !prev);
              }}
              title={descending ? '切换为正序' : '切换为倒序'}
            >
              <svg
                className='w-3.5 h-3.5'
                fill='none'
                stroke='currentColor'
                viewBox='0 0 24 24'
              >
                <path
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  strokeWidth='2'
                  d='M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4'
                />
              </svg>
            </button>
          </div>

          {/* 集数网格 */}
          <div className='grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-4 xl:grid-cols-5 gap-2 overflow-y-auto pr-0.5 content-start flex-1'>
            {(() => {
              const len = currentEnd - currentStart + 1;
              const episodes = Array.from({ length: len }, (_, i) =>
                descending ? currentEnd - i : currentStart + i
              );
              return episodes;
            })().map((episodeNumber) => {
              const isActive = episodeNumber === value;
              return (
                <button
                  key={episodeNumber}
                  onClick={() => handleEpisodeClick(episodeNumber - 1)}
                  className={`h-9 px-2 flex items-center justify-center text-xs sm:text-sm rounded-md transition-all duration-200 whitespace-nowrap font-mono ${
                    isActive
                      ? 'bg-[#E50914] text-white font-semibold shadow-[0_4px_14px_rgba(229,9,20,0.35)]'
                      : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.11] text-gray-700 dark:text-white/80'
                  }`}
                >
                  {(() => {
                    const title = episodes_titles?.[episodeNumber - 1];
                    if (!title) {
                      return episodeNumber;
                    }
                    // 如果匹配"第X集"、"第X话"、"X集"、"X话"格式，提取中间的数字
                    const match = title.match(/(?:第)?(\d+)(?:集|话)/);
                    if (match) {
                      return match[1];
                    }
                    return title;
                  })()}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 换源 Tab 内容 */}
      {activeTab === 'sources' && (
        <div className='px-4 pt-3 pb-4 flex-1 min-h-0 flex flex-col'>
          {sourceSearchLoading && availableSources.length === 0 && (
            <div className='flex items-center justify-center py-8'>
              <div className='animate-spin rounded-full h-5 w-5 border-2 border-white/15 border-t-[#E50914]'></div>
              <span className='ml-2.5 text-xs text-gray-500 dark:text-white/60'>
                正在并发检索线路...
              </span>
            </div>
          )}

          {sourceSearchError && availableSources.length === 0 && (
            <div className='flex items-center justify-center py-10'>
              <div className='text-center'>
                <AlertCircle
                  className='w-6 h-6 mx-auto mb-2 text-[#E50914]/80'
                  strokeWidth={1.75}
                />
                <p className='text-xs text-gray-600 dark:text-white/60'>
                  {sourceSearchError}
                </p>
              </div>
            </div>
          )}

          {!sourceSearchLoading &&
            !sourceSearchError &&
            availableSources.length === 0 && (
              <div className='flex items-center justify-center py-10'>
                <div className='text-center'>
                  <Tv
                    className='w-6 h-6 mx-auto mb-2 text-gray-400 dark:text-white/35'
                    strokeWidth={1.75}
                  />
                  <p className='text-xs text-gray-500 dark:text-white/50'>
                    暂无可用的换源
                  </p>
                </div>
              </div>
            )}

          {availableSources.length > 0 &&
            (() => {
              const failedCount = availableSources.filter((s) => {
                const info = videoInfoMap.get(`${s.source}-${s.id}`);
                const isCurr =
                  s.source?.toString() === currentSource?.toString() &&
                  s.id?.toString() === currentId?.toString();
                return info?.hasError && !isCurr;
              }).length;

              const sortedSources = [...availableSources]
                .filter((s) => {
                  if (!hideFailedSources) return true;
                  const isCurr =
                    s.source?.toString() === currentSource?.toString() &&
                    s.id?.toString() === currentId?.toString();
                  if (isCurr) return true;
                  const info = videoInfoMap.get(`${s.source}-${s.id}`);
                  return !info?.hasError;
                })
                .sort((a, b) => {
                  const aIsCurrent =
                    a.source?.toString() === currentSource?.toString() &&
                    a.id?.toString() === currentId?.toString();
                  const bIsCurrent =
                    b.source?.toString() === currentSource?.toString() &&
                    b.id?.toString() === currentId?.toString();
                  if (aIsCurrent && !bIsCurrent) return -1;
                  if (!aIsCurrent && bIsCurrent) return 1;

                  const aInfo = videoInfoMap.get(`${a.source}-${a.id}`);
                  const bInfo = videoInfoMap.get(`${b.source}-${b.id}`);

                  // 状态分层：可用已测速(0) > 测速中/未测(1) > 检测失败(2)
                  const getTier = (info?: VideoInfo) => {
                    if (!info) return 1;
                    if (info.hasError) return 2;
                    return 0;
                  };
                  const tierDiff = getTier(aInfo) - getTier(bInfo);
                  if (tierDiff !== 0) return tierDiff;

                  if (aInfo && bInfo && !aInfo.hasError && !bInfo.hasError) {
                    const qDiff =
                      getQualityRank(bInfo.quality) -
                      getQualityRank(aInfo.quality);
                    if (qDiff !== 0) return qDiff;

                    const sDiff =
                      parseSpeedKbps(bInfo.loadSpeed) -
                      parseSpeedKbps(aInfo.loadSpeed);
                    if (Math.abs(sDiff) > 50) return sDiff;

                    if (aInfo.pingTime > 0 && bInfo.pingTime > 0) {
                      return aInfo.pingTime - bInfo.pingTime;
                    }
                  }
                  return 0;
                });

              return (
                <div className='flex-1 min-h-0 flex flex-col'>
                  {failedCount > 0 && (
                    <div className='flex items-center justify-between pb-2.5 mb-1.5 border-b border-black/[0.05] dark:border-white/[0.06] flex-shrink-0'>
                      <span className='text-[11px] text-gray-500 dark:text-white/40'>
                        已按画质与网速优选排序
                      </span>
                      <button
                        type='button'
                        onClick={() => setHideFailedSources((prev) => !prev)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors border ${
                          hideFailedSources
                            ? 'bg-[#E50914]/15 border-[#E50914]/40 text-[#E50914]'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/[0.06] dark:border-white/[0.08] text-gray-500 dark:text-white/55 hover:text-gray-900 dark:hover:text-white'
                        }`}
                      >
                        {hideFailedSources && <Check className='w-3 h-3' />}
                        <span>仅看可用</span>
                      </button>
                    </div>
                  )}

                  <div className='flex-1 overflow-y-auto space-y-1.5 pr-0.5'>
                    {sortedSources.map((source) => {
                      const isCurrentSource =
                        source.source?.toString() ===
                          currentSource?.toString() &&
                        source.id?.toString() === currentId?.toString();
                      const sourceKey = `${source.source}-${source.id}`;
                      const videoInfo = videoInfoMap.get(sourceKey);
                      const isFailed = Boolean(videoInfo?.hasError);

                      return (
                        <div
                          key={sourceKey}
                          onClick={() =>
                            !isCurrentSource && handleSourceClick(source)
                          }
                          className={`px-3.5 py-3 rounded-lg transition-all select-none duration-200 ${
                            isCurrentSource
                              ? 'bg-black/[0.04] dark:bg-white/[0.07] border border-[#E50914]/75'
                              : isFailed
                              ? 'border border-transparent opacity-55 hover:opacity-90 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer'
                              : 'border border-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer'
                          }`}
                        >
                          {/* 顶行：状态点 + 源名称 | 画质徽章 */}
                          <div className='flex items-center justify-between gap-2'>
                            <div className='flex items-center gap-2 min-w-0'>
                              {isCurrentSource && (
                                <span className='w-1.5 h-1.5 rounded-full bg-[#E50914] flex-shrink-0' />
                              )}
                              <span className='font-semibold text-sm text-gray-900 dark:text-white truncate'>
                                {source.source_name}
                              </span>
                            </div>

                            {videoInfo && videoInfo.quality !== '未知' ? (
                              videoInfo.hasError ? (
                                <span className='bg-rose-500/10 border border-rose-500/20 text-rose-400 px-1.5 py-0.5 rounded text-[11px] font-medium flex-shrink-0'>
                                  检测失败
                                </span>
                              ) : (
                                (() => {
                                  const isUltraHigh = ['4K', '2K'].includes(
                                    videoInfo.quality
                                  );
                                  const isHigh = ['1080p', '720p'].includes(
                                    videoInfo.quality
                                  );
                                  const badgeClasses = isUltraHigh
                                    ? 'bg-purple-500/15 border-purple-400/30 text-purple-300'
                                    : isHigh
                                    ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                                    : 'bg-amber-500/15 border-amber-400/30 text-amber-300';
                                  return (
                                    <span
                                      className={`border ${badgeClasses} px-1.5 py-0.5 rounded text-[11px] font-bold flex-shrink-0`}
                                    >
                                      {videoInfo.quality}
                                    </span>
                                  );
                                })()
                              )
                            ) : optimizationEnabled ? (
                              <span className='text-[10px] text-gray-400 dark:text-white/30 flex-shrink-0'>
                                测速中
                              </span>
                            ) : null}
                          </div>

                          {/* 底行：匹配片名与集数 | 网速与延迟 */}
                          <div className='flex items-center justify-between gap-2 mt-1.5'>
                            <span className='text-xs text-gray-500 dark:text-white/45 truncate'>
                              {source.title}
                              {source.episodes.length > 1
                                ? ` · ${source.episodes.length} 集`
                                : ''}
                            </span>

                            {videoInfo && !videoInfo.hasError ? (
                              <div className='flex items-center gap-2 flex-shrink-0'>
                                <span className='text-emerald-600 dark:text-emerald-400 font-medium text-xs'>
                                  {videoInfo.loadSpeed}
                                </span>
                                <span className='text-xs text-gray-400 dark:text-white/45'>
                                  {videoInfo.pingTime}ms
                                </span>
                              </div>
                            ) : videoInfo?.hasError ? (
                              <span className='text-gray-400 dark:text-white/35 text-xs flex-shrink-0'>
                                测速不可用
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}

                    {sourceSearchLoading && (
                      <div className='flex items-center justify-center py-2.5 gap-2'>
                        <div className='animate-spin rounded-full h-3.5 w-3.5 border-2 border-white/15 border-t-[#E50914]' />
                        <span className='text-[11px] text-gray-400 dark:text-white/40'>
                          继续搜索其他线路...
                        </span>
                      </div>
                    )}

                    <div className='pt-2 mt-1 border-t border-black/[0.06] dark:border-white/[0.07]'>
                      <button
                        type='button'
                        onClick={() => {
                          if (videoTitle) {
                            router.push(
                              `/search?q=${encodeURIComponent(videoTitle)}`
                            );
                          }
                        }}
                        className='w-full text-center text-xs text-gray-500 dark:text-white/45 hover:text-[#E50914] dark:hover:text-white transition-colors py-2'
                      >
                        影片匹配有误？点击去搜索
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
        </div>
      )}
    </div>
  );
};

export default EpisodeSelector;
