/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps, no-console, @next/next/no-img-element */

'use client';

import Artplayer from 'artplayer';
import he from 'he';
import Hls from 'hls.js';
import {
  AlertCircle,
  ExternalLink,
  Heart,
  Info,
  Keyboard,
  Lamp,
  LampFloor,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

import { openQuickView } from '@/lib/cinema-events';
import {
  deleteFavorite,
  deletePlayRecord,
  deleteSkipConfig,
  generateStorageKey,
  getAllPlayRecords,
  getSkipConfig,
  isFavorited,
  saveFavorite,
  savePlayRecord,
  saveSkipConfig,
  subscribeToDataUpdates,
} from '@/lib/db.client';
import { SearchResult } from '@/lib/types';
import { processImageUrl } from '@/lib/utils';

import EpisodeSelector from '@/components/EpisodeSelector';
import PageLayout from '@/components/PageLayout';

// 扩展 HTMLVideoElement 类型以支持 hls 属性
declare global {
  interface HTMLVideoElement {
    hls?: any;
  }
}

// Wake Lock API 类型声明
interface WakeLockSentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
  removeEventListener(type: 'release', listener: () => void): void;
}

function PlayPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // -----------------------------------------------------------------------------
  // 状态变量（State）
  // -----------------------------------------------------------------------------
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<SearchResult | null>(null);

  // 收藏状态
  const [favorited, setFavorited] = useState(false);
  // 影院熄灯模式
  const [theaterLightsOff, setTheaterLightsOff] = useState(false);
  // 快捷键一览浮层
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  // 画内轻提示（如自动切源提示）
  const [stageToast, setStageToast] = useState<string | null>(null);
  const stageToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 网飞式片尾「下一集」提示与倒计时状态
  const [nearEndPrompt, setNearEndPrompt] = useState(false);
  const [nextEpCountdown, setNextEpCountdown] = useState<number | null>(null);
  const [nextEpDismissed, setNextEpDismissed] = useState(false);
  const nextEpDismissedRef = useRef(false);
  useEffect(() => {
    nextEpDismissedRef.current = nextEpDismissed;
  }, [nextEpDismissed]);

  const showToast = (msg: string) => {
    setStageToast(msg);
    if (stageToastTimerRef.current) clearTimeout(stageToastTimerRef.current);
    stageToastTimerRef.current = setTimeout(() => {
      setStageToast(null);
    }, 3800);
  };

  // 跳过片头片尾配置
  const [skipConfig, setSkipConfig] = useState<{
    enable: boolean;
    intro_time: number;
    outro_time: number;
  }>({
    enable: false,
    intro_time: 0,
    outro_time: 0,
  });
  const skipConfigRef = useRef(skipConfig);
  useEffect(() => {
    skipConfigRef.current = skipConfig;
  }, [
    skipConfig,
    skipConfig.enable,
    skipConfig.intro_time,
    skipConfig.outro_time,
  ]);

  // 跳过检查的时间间隔控制
  const lastSkipCheckRef = useRef(0);

  // 去广告开关（从 localStorage 继承，默认 true）
  const [blockAdEnabled, setBlockAdEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const v = localStorage.getItem('enable_blockad');
      if (v !== null) return v === 'true';
    }
    return true;
  });
  const blockAdEnabledRef = useRef(blockAdEnabled);
  useEffect(() => {
    blockAdEnabledRef.current = blockAdEnabled;
  }, [blockAdEnabled]);

  // 视频基本信息
  const [videoTitle, setVideoTitle] = useState(searchParams.get('title') || '');
  const [videoYear, setVideoYear] = useState(searchParams.get('year') || '');
  const [videoCover, setVideoCover] = useState('');
  const [videoDoubanId, setVideoDoubanId] = useState(0);
  // 当前源和ID
  const [currentSource, setCurrentSource] = useState(
    searchParams.get('source') || ''
  );
  const [currentId, setCurrentId] = useState(searchParams.get('id') || '');

  // 搜索所需信息
  const [searchTitle] = useState(searchParams.get('stitle') || '');
  const [searchType] = useState(searchParams.get('stype') || '');

  // 是否需要优选
  const [needPrefer, setNeedPrefer] = useState(
    searchParams.get('prefer') === 'true'
  );
  const needPreferRef = useRef(needPrefer);
  useEffect(() => {
    needPreferRef.current = needPrefer;
  }, [needPrefer]);
  // 集数相关
  const [currentEpisodeIndex, setCurrentEpisodeIndex] = useState(0);

  const currentSourceRef = useRef(currentSource);
  const currentIdRef = useRef(currentId);
  const videoTitleRef = useRef(videoTitle);
  const videoYearRef = useRef(videoYear);
  const detailRef = useRef<SearchResult | null>(detail);
  const currentEpisodeIndexRef = useRef(currentEpisodeIndex);

  // 同步最新值到 refs
  useEffect(() => {
    currentSourceRef.current = currentSource;
    currentIdRef.current = currentId;
    detailRef.current = detail;
    currentEpisodeIndexRef.current = currentEpisodeIndex;
    videoTitleRef.current = videoTitle;
    videoYearRef.current = videoYear;
  }, [
    currentSource,
    currentId,
    detail,
    currentEpisodeIndex,
    videoTitle,
    videoYear,
  ]);

  // 视频播放地址
  const [videoUrl, setVideoUrl] = useState('');

  // 总集数
  const totalEpisodes = detail?.episodes?.length || 0;

  // 用于记录是否需要在播放器 ready 后跳转到指定进度
  const resumeTimeRef = useRef<number | null>(null);
  // 上次使用的音量，默认 0.7
  const lastVolumeRef = useRef<number>(0.7);
  // 上次使用的播放速率，默认 1.0
  const lastPlaybackRateRef = useRef<number>(1.0);

  // 换源相关状态
  const [availableSources, setAvailableSources] = useState<SearchResult[]>([]);
  const availableSourcesRef = useRef<SearchResult[]>([]);
  useEffect(() => {
    availableSourcesRef.current = availableSources;
  }, [availableSources]);
  const [sourceSearchLoading, setSourceSearchLoading] = useState(false);
  const [sourceSearchError, setSourceSearchError] = useState<string | null>(
    null
  );

  // 智能断流自动切源（Auto-Failover）状态 refs
  const failedSourcesRef = useRef<Set<string>>(new Set());
  const autoFailoverCountRef = useRef<number>(0);
  const playbackReadyRef = useRef<boolean>(false);
  const failoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSourceChangeRef = useRef<
    (
      source: string,
      id: string,
      title: string,
      isAutoFailover?: boolean
    ) => Promise<void>
  >(async () => undefined);

  // 保存测速结果状态（由换源面板异步测速）
  const [precomputedVideoInfo] = useState<
    Map<string, { quality: string; loadSpeed: string; pingTime: number }>
  >(new Map());

  // 流式搜索 SSE 引用及历史恢复防重入 key
  const eventSourceRef = useRef<EventSource | null>(null);
  const restoredSourceKeyRef = useRef<string>('');

  // 折叠状态（仅在 lg 及以上屏幕有效）
  const [isEpisodeSelectorCollapsed, setIsEpisodeSelectorCollapsed] =
    useState(false);

  // 换源加载状态
  const [isVideoLoading, setIsVideoLoading] = useState(true);
  const [videoLoadingStage, setVideoLoadingStage] = useState<
    'initing' | 'sourceChanging'
  >('initing');

  // 播放进度保存相关
  const saveIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastSaveTimeRef = useRef<number>(0);

  const artPlayerRef = useRef<any>(null);
  const artRef = useRef<HTMLDivElement | null>(null);

  // Wake Lock 相关
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  // -----------------------------------------------------------------------------
  // 工具函数（Utils）
  // -----------------------------------------------------------------------------

  // 更新视频地址
  const updateVideoUrl = (
    detailData: SearchResult | null,
    episodeIndex: number
  ) => {
    if (
      !detailData ||
      !detailData.episodes ||
      episodeIndex >= detailData.episodes.length
    ) {
      setVideoUrl('');
      return;
    }
    const newUrl = detailData?.episodes[episodeIndex] || '';
    if (newUrl !== videoUrl) {
      setVideoUrl(newUrl);
    }
  };

  const ensureVideoSource = (video: HTMLVideoElement | null, url: string) => {
    if (!video || !url) return;
    const sources = Array.from(video.getElementsByTagName('source'));
    const existed = sources.some((s) => s.src === url);
    if (!existed) {
      // 移除旧的 source，保持唯一
      sources.forEach((s) => s.remove());
      const sourceEl = document.createElement('source');
      sourceEl.src = url;
      video.appendChild(sourceEl);
    }

    // 始终允许远程播放（AirPlay / Cast）
    video.disableRemotePlayback = false;
    // 如果曾经有禁用属性，移除之
    if (video.hasAttribute('disableRemotePlayback')) {
      video.removeAttribute('disableRemotePlayback');
    }
  };

  // Wake Lock 相关函数
  const requestWakeLock = async () => {
    try {
      if ('wakeLock' in navigator) {
        wakeLockRef.current = await (navigator as any).wakeLock.request(
          'screen'
        );
        console.log('Wake Lock 已启用');
      }
    } catch (err) {
      console.warn('Wake Lock 请求失败:', err);
    }
  };

  const releaseWakeLock = async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        console.log('Wake Lock 已释放');
      }
    } catch (err) {
      console.warn('Wake Lock 释放失败:', err);
    }
  };

  // 清理播放器资源的统一函数
  const cleanupPlayer = () => {
    if (artPlayerRef.current) {
      try {
        // 销毁 HLS 实例
        if (artPlayerRef.current.video && artPlayerRef.current.video.hls) {
          artPlayerRef.current.video.hls.destroy();
        }

        // 销毁 ArtPlayer 实例
        artPlayerRef.current.destroy();
        artPlayerRef.current = null;

        console.log('播放器资源已清理');
      } catch (err) {
        console.warn('清理播放器资源时出错:', err);
        artPlayerRef.current = null;
      }
    }
  };

  // 去广告相关函数
  function filterAdsFromM3U8(m3u8Content: string): string {
    if (!m3u8Content) return '';

    // 按行分割M3U8内容
    const lines = m3u8Content.split('\n');
    const filteredLines = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // 只过滤#EXT-X-DISCONTINUITY标识
      if (!line.includes('#EXT-X-DISCONTINUITY')) {
        filteredLines.push(line);
      }
    }

    return filteredLines.join('\n');
  }

  // 跳过片头片尾配置相关函数
  const handleSkipConfigChange = async (newConfig: {
    enable: boolean;
    intro_time: number;
    outro_time: number;
  }) => {
    if (!currentSourceRef.current || !currentIdRef.current) return;

    try {
      setSkipConfig(newConfig);
      if (!newConfig.enable && !newConfig.intro_time && !newConfig.outro_time) {
        await deleteSkipConfig(currentSourceRef.current, currentIdRef.current);
        artPlayerRef.current.setting.update({
          name: '跳过片头片尾',
          html: '跳过片头片尾',
          switch: skipConfigRef.current.enable,
          onSwitch: function (item: any) {
            const newConfig = {
              ...skipConfigRef.current,
              enable: !item.switch,
            };
            handleSkipConfigChange(newConfig);
            return !item.switch;
          },
        });
        artPlayerRef.current.setting.update({
          name: '设置片头',
          html: '设置片头',
          icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="12" r="2" fill="#ffffff"/><path d="M9 12L17 12" stroke="#ffffff" stroke-width="2"/><path d="M17 6L17 18" stroke="#ffffff" stroke-width="2"/></svg>',
          tooltip:
            skipConfigRef.current.intro_time === 0
              ? '设置片头时间'
              : `${formatTime(skipConfigRef.current.intro_time)}`,
          onClick: function () {
            const currentTime = artPlayerRef.current?.currentTime || 0;
            if (currentTime > 0) {
              const newConfig = {
                ...skipConfigRef.current,
                intro_time: currentTime,
              };
              handleSkipConfigChange(newConfig);
              return `${formatTime(currentTime)}`;
            }
          },
        });
        artPlayerRef.current.setting.update({
          name: '设置片尾',
          html: '设置片尾',
          icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 6L7 18" stroke="#ffffff" stroke-width="2"/><path d="M7 12L15 12" stroke="#ffffff" stroke-width="2"/><circle cx="19" cy="12" r="2" fill="#ffffff"/></svg>',
          tooltip:
            skipConfigRef.current.outro_time >= 0
              ? '设置片尾时间'
              : `-${formatTime(-skipConfigRef.current.outro_time)}`,
          onClick: function () {
            const outroTime =
              -(
                artPlayerRef.current?.duration -
                artPlayerRef.current?.currentTime
              ) || 0;
            if (outroTime < 0) {
              const newConfig = {
                ...skipConfigRef.current,
                outro_time: outroTime,
              };
              handleSkipConfigChange(newConfig);
              return `-${formatTime(-outroTime)}`;
            }
          },
        });
      } else {
        await saveSkipConfig(
          currentSourceRef.current,
          currentIdRef.current,
          newConfig
        );
      }
      console.log('跳过片头片尾配置已保存:', newConfig);
    } catch (err) {
      console.error('保存跳过片头片尾配置失败:', err);
    }
  };

  const formatTime = (seconds: number): string => {
    if (seconds === 0) return '00:00';

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = Math.round(seconds % 60);

    if (hours === 0) {
      // 不到一小时，格式为 00:00
      return `${minutes.toString().padStart(2, '0')}:${remainingSeconds
        .toString()
        .padStart(2, '0')}`;
    } else {
      // 超过一小时，格式为 00:00:00
      return `${hours.toString().padStart(2, '0')}:${minutes
        .toString()
        .padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
  };

  class CustomHlsJsLoader extends Hls.DefaultConfig.loader {
    constructor(config: any) {
      super(config);
      const load = this.load.bind(this);
      this.load = function (context: any, config: any, callbacks: any) {
        // 拦截manifest和level请求
        if (
          (context as any).type === 'manifest' ||
          (context as any).type === 'level'
        ) {
          const onSuccess = callbacks.onSuccess;
          callbacks.onSuccess = function (
            response: any,
            stats: any,
            context: any
          ) {
            // 如果是m3u8文件，处理内容以移除广告分段
            if (response.data && typeof response.data === 'string') {
              // 过滤掉广告段 - 实现更精确的广告过滤逻辑
              response.data = filterAdsFromM3U8(response.data);
            }
            return onSuccess(response, stats, context, null);
          };
        }
        // 执行原始load方法
        load(context, config, callbacks);
      };
    }
  }

  // 当集数索引变化时自动更新视频地址
  useEffect(() => {
    updateVideoUrl(detail, currentEpisodeIndex);
  }, [detail, currentEpisodeIndex]);

  // 进入页面时零等待秒开：已有源直取详情，无源则流式首源抢占，其余源后台静默补全
  useEffect(() => {
    let cancelled = false;

    const commitPlaybackDetail = (detailData: SearchResult) => {
      if (cancelled) return;
      setNeedPrefer(false);
      setCurrentSource(detailData.source);
      setCurrentId(detailData.id);
      setVideoYear(detailData.year);
      setVideoTitle(detailData.title || videoTitleRef.current);
      setVideoCover(detailData.poster);
      setVideoDoubanId(detailData.douban_id || 0);
      setDetail(detailData);
      if (currentEpisodeIndexRef.current >= detailData.episodes.length) {
        setCurrentEpisodeIndex(0);
      }

      const newUrl = new URL(window.location.href);
      newUrl.searchParams.set('source', detailData.source);
      newUrl.searchParams.set('id', detailData.id);
      if (detailData.year) newUrl.searchParams.set('year', detailData.year);
      newUrl.searchParams.set('title', detailData.title);
      newUrl.searchParams.delete('prefer');
      window.history.replaceState({}, '', newUrl.toString());

      setLoading(false);
    };

    const isStrictMatch = (r: SearchResult) => {
      const norm = (s: string) => (s || '').replaceAll(' ', '').toLowerCase();
      if (!r.episodes || r.episodes.length === 0) return false;
      if (norm(r.title) !== norm(videoTitleRef.current)) return false;
      if (
        videoYearRef.current &&
        r.year &&
        r.year !== 'unknown' &&
        r.year.toLowerCase() !== videoYearRef.current.toLowerCase()
      ) {
        return false;
      }
      if (searchType === 'tv' && r.episodes.length <= 1) return false;
      if (searchType === 'movie' && r.episodes.length !== 1) return false;
      return true;
    };

    const isLooseMatch = (r: SearchResult) => {
      const norm = (s: string) => (s || '').replaceAll(' ', '').toLowerCase();
      return (
        Boolean(r.episodes && r.episodes.length > 0) &&
        norm(r.title).includes(norm(videoTitleRef.current))
      );
    };

    const mergeSources = (
      prev: SearchResult[],
      incoming: SearchResult[]
    ): SearchResult[] => {
      const seen = new Set(prev.map((s) => `${s.source}-${s.id}`));
      const next = [...prev];
      incoming.forEach((item) => {
        const key = `${item.source}-${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          next.push(item);
        }
      });
      return next;
    };

    const fallbackTraditionalSearch = async (
      query: string,
      shouldCommit: boolean
    ) => {
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(query.trim())}`
        );
        if (!response.ok) throw new Error('搜索失败');
        const data = await response.json();
        const rawResults = (data.results || []) as SearchResult[];
        const strict = rawResults.filter(isStrictMatch);
        const finalPool =
          strict.length > 0 ? strict : rawResults.filter(isLooseMatch);

        if (cancelled) return;
        if (finalPool.length > 0) {
          setAvailableSources((prev) => mergeSources(prev, finalPool));
          if (shouldCommit) {
            commitPlaybackDetail(finalPool[0]);
          }
        } else if (shouldCommit) {
          setError('未找到匹配的可播放片源');
          setLoading(false);
          setIsVideoLoading(false);
        }
      } catch (err) {
        if (cancelled) return;
        setSourceSearchError(err instanceof Error ? err.message : '搜索失败');
        if (shouldCommit) {
          setError('未找到匹配的可播放片源');
          setLoading(false);
          setIsVideoLoading(false);
        }
      } finally {
        if (!cancelled) setSourceSearchLoading(false);
      }
    };

    const streamSearchSources = (
      query: string,
      onFirstMatch?: (first: SearchResult) => void
    ) => {
      if (!query.trim()) {
        setSourceSearchLoading(false);
        return;
      }

      if (eventSourceRef.current) {
        try {
          eventSourceRef.current.close();
        } catch {
          /* ignore */
        }
        eventSourceRef.current = null;
      }

      setSourceSearchLoading(true);
      setSourceSearchError(null);

      let committed = !onFirstMatch;
      const loosePool: SearchResult[] = [];

      const es = new EventSource(
        `/api/search/ws?q=${encodeURIComponent(query.trim())}`
      );
      eventSourceRef.current = es;

      es.onmessage = (event) => {
        if (cancelled || !event.data) return;
        try {
          const payload = JSON.parse(event.data);
          if (
            payload.type === 'source_result' &&
            Array.isArray(payload.results)
          ) {
            const incoming = payload.results as SearchResult[];
            const strict = incoming.filter(isStrictMatch);
            incoming.forEach((item) => {
              if (isLooseMatch(item)) loosePool.push(item);
            });

            if (strict.length > 0) {
              setAvailableSources((prev) => mergeSources(prev, strict));
              if (!committed && onFirstMatch) {
                committed = true;
                onFirstMatch(strict[0]);
              }
            }
          } else if (payload.type === 'complete') {
            try {
              es.close();
            } catch {
              /* ignore */
            }
            if (eventSourceRef.current === es) {
              eventSourceRef.current = null;
            }
            setSourceSearchLoading(false);

            if (!committed && onFirstMatch) {
              if (loosePool.length > 0) {
                committed = true;
                setAvailableSources((prev) => mergeSources(prev, loosePool));
                onFirstMatch(loosePool[0]);
              } else {
                setError('未找到匹配的可播放片源');
                setLoading(false);
                setIsVideoLoading(false);
              }
            }
          }
        } catch {
          /* ignore malformed SSE event */
        }
      };

      es.onerror = () => {
        try {
          es.close();
        } catch {
          /* ignore */
        }
        if (eventSourceRef.current === es) {
          eventSourceRef.current = null;
        }
        if (!cancelled) {
          if (!committed) {
            committed = true;
            fallbackTraditionalSearch(query, true);
          } else {
            setSourceSearchLoading(false);
          }
        }
      };
    };

    const initAll = async () => {
      if (!currentSource && !currentId && !videoTitle && !searchTitle) {
        setError('缺少必要参数');
        setLoading(false);
        setIsVideoLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      // Case A: 已有指定源和 ID（如从继续观看/搜索点击进入），0.4s 直取详情秒开，同时后台流式补全备用源
      if (currentSource && currentId && !needPreferRef.current) {
        try {
          const detailResponse = await fetch(
            `/api/detail?source=${encodeURIComponent(
              currentSource
            )}&id=${encodeURIComponent(currentId)}`
          );
          if (detailResponse.ok) {
            const detailData = (await detailResponse.json()) as SearchResult;
            if (!cancelled && detailData.episodes?.length > 0) {
              setAvailableSources([detailData]);
              commitPlaybackDetail(detailData);
              streamSearchSources(
                searchTitle || detailData.title || videoTitle
              );
              return;
            }
          }
        } catch (err) {
          console.warn('直取视频详情失败，回退流式检索:', err);
        }
      }

      // Case B: 未指定源（如豆瓣海报/Hero 点击），流式搜索首源抢占秒播
      streamSearchSources(searchTitle || videoTitle, (first) => {
        commitPlaybackDetail(first);
      });
    };

    initAll();

    return () => {
      cancelled = true;
      if (eventSourceRef.current) {
        try {
          eventSourceRef.current.close();
        } catch {
          /* ignore */
        }
        eventSourceRef.current = null;
      }
    };
  }, []);

  // 播放记录与跳过片头片尾配置恢复（适配流式动态选源后的 currentSource/currentId）
  useEffect(() => {
    if (!currentSource || !currentId) return;
    const key = generateStorageKey(currentSource, currentId);
    if (restoredSourceKeyRef.current === key) return;
    restoredSourceKeyRef.current = key;

    const restoreUserState = async () => {
      try {
        const [allRecords, config] = await Promise.all([
          getAllPlayRecords(),
          getSkipConfig(currentSource, currentId),
        ]);
        const record = allRecords[key];
        if (record) {
          const targetIndex = Math.max(0, record.index - 1);
          if (targetIndex !== currentEpisodeIndexRef.current) {
            setCurrentEpisodeIndex(targetIndex);
          }
          if (record.play_time > 0) {
            resumeTimeRef.current = record.play_time;
          }
        }
        if (config) {
          setSkipConfig(config);
        }
      } catch (err) {
        console.error('恢复播放记录或跳过配置失败:', err);
      }
    };

    restoreUserState();
  }, [currentSource, currentId]);

  // 处理换源
  const handleSourceChange = async (
    newSource: string,
    newId: string,
    newTitle: string,
    isAutoFailover = false
  ) => {
    try {
      if (!isAutoFailover) {
        // 用户手动切源时重置自动容错计数并允许重试该源
        autoFailoverCountRef.current = 0;
        failedSourcesRef.current.delete(`${newSource}-${newId}`);
      }
      setNearEndPrompt(false);
      setNextEpCountdown(null);
      setNextEpDismissed(false);

      // 显示换源加载状态
      setVideoLoadingStage('sourceChanging');
      setIsVideoLoading(true);

      // 记录当前播放进度（仅在同一集数切换时恢复）
      const currentPlayTime = artPlayerRef.current?.currentTime || 0;
      console.log('换源前当前播放时间:', currentPlayTime);

      // 清除前一个历史记录
      if (currentSourceRef.current && currentIdRef.current) {
        try {
          await deletePlayRecord(
            currentSourceRef.current,
            currentIdRef.current
          );
          console.log('已清除前一个播放记录');
        } catch (err) {
          console.error('清除播放记录失败:', err);
        }
      }

      // 清除并设置下一个跳过片头片尾配置
      if (currentSourceRef.current && currentIdRef.current) {
        try {
          await deleteSkipConfig(
            currentSourceRef.current,
            currentIdRef.current
          );
          await saveSkipConfig(newSource, newId, skipConfigRef.current);
        } catch (err) {
          console.error('清除跳过片头片尾配置失败:', err);
        }
      }

      const newDetail = availableSourcesRef.current.find(
        (source) => source.source === newSource && source.id === newId
      );
      if (!newDetail) {
        setError('未找到匹配结果');
        return;
      }

      // 尝试跳转到当前正在播放的集数
      let targetIndex = currentEpisodeIndexRef.current;

      // 如果当前集数超出新源的范围，则跳转到第一集
      if (!newDetail.episodes || targetIndex >= newDetail.episodes.length) {
        targetIndex = 0;
      }

      // 如果仍然是同一集数且播放进度有效，则在播放器就绪后恢复到原始进度
      if (targetIndex !== currentEpisodeIndexRef.current) {
        resumeTimeRef.current = 0;
      } else if (
        (!resumeTimeRef.current || resumeTimeRef.current === 0) &&
        currentPlayTime > 1
      ) {
        resumeTimeRef.current = currentPlayTime;
      }

      // 更新URL参数（不刷新页面）
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.set('source', newSource);
      newUrl.searchParams.set('id', newId);
      newUrl.searchParams.set('year', newDetail.year);
      window.history.replaceState({}, '', newUrl.toString());

      setVideoTitle(newDetail.title || newTitle);
      setVideoYear(newDetail.year);
      setVideoCover(newDetail.poster);
      setVideoDoubanId(newDetail.douban_id || 0);
      setCurrentSource(newSource);
      setCurrentId(newId);
      setDetail(newDetail);
      setCurrentEpisodeIndex(targetIndex);
    } catch (err) {
      // 隐藏换源加载状态
      setIsVideoLoading(false);
      setError(err instanceof Error ? err.message : '换源失败');
    }
  };

  handleSourceChangeRef.current = handleSourceChange;

  // 智能断流自动切源：当当前线路超时未起播或遇 HLS 致命错误时，无缝切换至下一可用线路
  const tryAutoFailover = (reason: string) => {
    if (playbackReadyRef.current) return;
    if (autoFailoverCountRef.current >= 3) return;

    const currKey = `${currentSourceRef.current}-${currentIdRef.current}`;
    failedSourcesRef.current.add(currKey);

    const epIdx = currentEpisodeIndexRef.current;
    const candidates = availableSourcesRef.current.filter((s) => {
      const k = `${s.source}-${s.id}`;
      return (
        k !== currKey &&
        !failedSourcesRef.current.has(k) &&
        s.episodes?.length > 0
      );
    });

    if (candidates.length === 0) return;

    // 优先选择包含当前集数的备用源
    const nextSource =
      candidates.find((s) => s.episodes.length > epIdx) || candidates[0];

    autoFailoverCountRef.current += 1;
    if (failoverTimerRef.current) {
      clearTimeout(failoverTimerRef.current);
      failoverTimerRef.current = null;
    }
    showToast(`${reason}，已自动切换至「${nextSource.source_name}」`);
    handleSourceChangeRef.current(
      nextSource.source,
      nextSource.id,
      nextSource.title,
      true
    );
  };

  // 片尾 5 秒倒计时自动播放下一集
  useEffect(() => {
    if (nextEpCountdown === null) return;
    if (nextEpCountdown <= 0) {
      setNextEpCountdown(null);
      setNearEndPrompt(false);
      handleNextEpisode();
      return;
    }
    const timer = setTimeout(() => {
      setNextEpCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [nextEpCountdown]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyboardShortcuts);
    return () => {
      document.removeEventListener('keydown', handleKeyboardShortcuts);
    };
  }, []);

  // ---------------------------------------------------------------------------
  // 集数切换
  // ---------------------------------------------------------------------------
  // 处理集数切换
  const handleEpisodeChange = (episodeNumber: number) => {
    if (episodeNumber >= 0 && episodeNumber < totalEpisodes) {
      // 在更换集数前保存当前播放进度
      if (artPlayerRef.current && artPlayerRef.current.paused) {
        saveCurrentPlayProgress();
      }
      autoFailoverCountRef.current = 0;
      setNearEndPrompt(false);
      setNextEpCountdown(null);
      setNextEpDismissed(false);
      setCurrentEpisodeIndex(episodeNumber);
    }
  };

  const handlePreviousEpisode = () => {
    const d = detailRef.current;
    const idx = currentEpisodeIndexRef.current;
    if (d && d.episodes && idx > 0) {
      if (artPlayerRef.current && !artPlayerRef.current.paused) {
        saveCurrentPlayProgress();
      }
      autoFailoverCountRef.current = 0;
      setNearEndPrompt(false);
      setNextEpCountdown(null);
      setNextEpDismissed(false);
      setCurrentEpisodeIndex(idx - 1);
    }
  };

  const handleNextEpisode = () => {
    const d = detailRef.current;
    const idx = currentEpisodeIndexRef.current;
    if (d && d.episodes && idx < d.episodes.length - 1) {
      if (artPlayerRef.current && !artPlayerRef.current.paused) {
        saveCurrentPlayProgress();
      }
      autoFailoverCountRef.current = 0;
      setNearEndPrompt(false);
      setNextEpCountdown(null);
      setNextEpDismissed(false);
      setCurrentEpisodeIndex(idx + 1);
    }
  };

  // ---------------------------------------------------------------------------
  // 键盘快捷键
  // ---------------------------------------------------------------------------
  // 处理全局快捷键
  const handleKeyboardShortcuts = (e: KeyboardEvent) => {
    // 忽略带 Cmd/Ctrl 的系统快捷键及输入框中的按键事件
    if (e.metaKey || e.ctrlKey) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    // ? 键 = 打开/关闭快捷键指南
    if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      setShowShortcutsModal((prev) => !prev);
      e.preventDefault();
      return;
    }

    // Escape = 关闭快捷键指南或退出熄灯模式
    if (e.key === 'Escape') {
      setShowShortcutsModal(false);
      setTheaterLightsOff(false);
      return;
    }

    // L 键 = 切换影院熄灯模式
    if (e.key === 'l' || e.key === 'L') {
      setTheaterLightsOff((prev) => {
        const next = !prev;
        if (next) setIsEpisodeSelectorCollapsed(true);
        showToast(
          next ? '已开启影院熄灯模式（按 L 退出）' : '已退出影院熄灯模式'
        );
        return next;
      });
      e.preventDefault();
      return;
    }

    // M 键 = 切换静音
    if (e.key === 'm' || e.key === 'M') {
      if (artPlayerRef.current) {
        artPlayerRef.current.muted = !artPlayerRef.current.muted;
        artPlayerRef.current.notice.show = artPlayerRef.current.muted
          ? '已静音'
          : '已取消静音';
        e.preventDefault();
      }
      return;
    }

    // Alt + 左箭头 = 上一集
    if (e.altKey && e.key === 'ArrowLeft') {
      if (detailRef.current && currentEpisodeIndexRef.current > 0) {
        handlePreviousEpisode();
        e.preventDefault();
      }
    }

    // Alt + 右箭头 = 下一集
    if (e.altKey && e.key === 'ArrowRight') {
      const d = detailRef.current;
      const idx = currentEpisodeIndexRef.current;
      if (d && idx < d.episodes.length - 1) {
        handleNextEpisode();
        e.preventDefault();
      }
    }

    // 左箭头 = 快退
    if (!e.altKey && e.key === 'ArrowLeft') {
      if (artPlayerRef.current && artPlayerRef.current.currentTime > 5) {
        artPlayerRef.current.currentTime -= 10;
        e.preventDefault();
      }
    }

    // 右箭头 = 快进
    if (!e.altKey && e.key === 'ArrowRight') {
      if (
        artPlayerRef.current &&
        artPlayerRef.current.currentTime < artPlayerRef.current.duration - 5
      ) {
        artPlayerRef.current.currentTime += 10;
        e.preventDefault();
      }
    }

    // 上箭头 = 音量+
    if (e.key === 'ArrowUp') {
      if (artPlayerRef.current && artPlayerRef.current.volume < 1) {
        artPlayerRef.current.volume =
          Math.round((artPlayerRef.current.volume + 0.1) * 10) / 10;
        artPlayerRef.current.notice.show = `音量: ${Math.round(
          artPlayerRef.current.volume * 100
        )}`;
        e.preventDefault();
      }
    }

    // 下箭头 = 音量-
    if (e.key === 'ArrowDown') {
      if (artPlayerRef.current && artPlayerRef.current.volume > 0) {
        artPlayerRef.current.volume =
          Math.round((artPlayerRef.current.volume - 0.1) * 10) / 10;
        artPlayerRef.current.notice.show = `音量: ${Math.round(
          artPlayerRef.current.volume * 100
        )}`;
        e.preventDefault();
      }
    }

    // 空格 = 播放/暂停
    if (e.key === ' ') {
      if (artPlayerRef.current) {
        artPlayerRef.current.toggle();
        e.preventDefault();
      }
    }

    // f 键 = 切换全屏
    if (e.key === 'f' || e.key === 'F') {
      if (artPlayerRef.current) {
        artPlayerRef.current.fullscreen = !artPlayerRef.current.fullscreen;
        e.preventDefault();
      }
    }
  };

  // ---------------------------------------------------------------------------
  // 播放记录相关
  // ---------------------------------------------------------------------------
  // 保存播放进度
  const saveCurrentPlayProgress = async () => {
    if (
      !artPlayerRef.current ||
      !currentSourceRef.current ||
      !currentIdRef.current ||
      !videoTitleRef.current ||
      !detailRef.current?.source_name
    ) {
      return;
    }

    const player = artPlayerRef.current;
    const currentTime = player.currentTime || 0;
    const duration = player.duration || 0;

    // 如果播放时间太短（少于5秒）或者视频时长无效，不保存
    if (currentTime < 1 || !duration) {
      return;
    }

    try {
      await savePlayRecord(currentSourceRef.current, currentIdRef.current, {
        title: videoTitleRef.current,
        source_name: detailRef.current?.source_name || '',
        year: detailRef.current?.year,
        cover: detailRef.current?.poster || '',
        index: currentEpisodeIndexRef.current + 1, // 转换为1基索引
        total_episodes: detailRef.current?.episodes.length || 1,
        play_time: Math.floor(currentTime),
        total_time: Math.floor(duration),
        save_time: Date.now(),
        search_title: searchTitle,
      });

      lastSaveTimeRef.current = Date.now();
      console.log('播放进度已保存:', {
        title: videoTitleRef.current,
        episode: currentEpisodeIndexRef.current + 1,
        year: detailRef.current?.year,
        progress: `${Math.floor(currentTime)}/${Math.floor(duration)}`,
      });
    } catch (err) {
      console.error('保存播放进度失败:', err);
    }
  };

  useEffect(() => {
    // 页面即将卸载时保存播放进度和清理资源
    const handleBeforeUnload = () => {
      saveCurrentPlayProgress();
      releaseWakeLock();
      cleanupPlayer();
    };

    // 页面可见性变化时保存播放进度和释放 Wake Lock
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        saveCurrentPlayProgress();
        releaseWakeLock();
      } else if (document.visibilityState === 'visible') {
        // 页面重新可见时，如果正在播放则重新请求 Wake Lock
        if (artPlayerRef.current && !artPlayerRef.current.paused) {
          requestWakeLock();
        }
      }
    };

    // 添加事件监听器
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      // 清理事件监听器
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentEpisodeIndex, detail, artPlayerRef.current]);

  // 清理定时器
  useEffect(() => {
    return () => {
      if (saveIntervalRef.current) {
        clearInterval(saveIntervalRef.current);
      }
    };
  }, []);

  // ---------------------------------------------------------------------------
  // 收藏相关
  // ---------------------------------------------------------------------------
  // 每当 source 或 id 变化时检查收藏状态
  useEffect(() => {
    if (!currentSource || !currentId) return;
    (async () => {
      try {
        const fav = await isFavorited(currentSource, currentId);
        setFavorited(fav);
      } catch (err) {
        console.error('检查收藏状态失败:', err);
      }
    })();
  }, [currentSource, currentId]);

  // 监听收藏数据更新事件
  useEffect(() => {
    if (!currentSource || !currentId) return;

    const unsubscribe = subscribeToDataUpdates(
      'favoritesUpdated',
      (favorites: Record<string, any>) => {
        const key = generateStorageKey(currentSource, currentId);
        const isFav = !!favorites[key];
        setFavorited(isFav);
      }
    );

    return unsubscribe;
  }, [currentSource, currentId]);

  // 切换收藏
  const handleToggleFavorite = async () => {
    if (
      !videoTitleRef.current ||
      !detailRef.current ||
      !currentSourceRef.current ||
      !currentIdRef.current
    )
      return;

    try {
      if (favorited) {
        // 如果已收藏，删除收藏
        await deleteFavorite(currentSourceRef.current, currentIdRef.current);
        setFavorited(false);
      } else {
        // 如果未收藏，添加收藏
        await saveFavorite(currentSourceRef.current, currentIdRef.current, {
          title: videoTitleRef.current,
          source_name: detailRef.current?.source_name || '',
          year: detailRef.current?.year,
          cover: detailRef.current?.poster || '',
          total_episodes: detailRef.current?.episodes.length || 1,
          save_time: Date.now(),
          search_title: searchTitle,
        });
        setFavorited(true);
      }
    } catch (err) {
      console.error('切换收藏失败:', err);
    }
  };

  useEffect(() => {
    if (
      !Artplayer ||
      !Hls ||
      !videoUrl ||
      loading ||
      currentEpisodeIndex === null ||
      !artRef.current
    ) {
      return;
    }

    // 确保选集索引有效
    if (
      !detail ||
      !detail.episodes ||
      currentEpisodeIndex >= detail.episodes.length ||
      currentEpisodeIndex < 0
    ) {
      setError(`选集索引无效，当前共 ${totalEpisodes} 集`);
      return;
    }

    if (!videoUrl) {
      setError('视频地址无效');
      return;
    }
    console.log(videoUrl);

    // 每次加载新流重置起播就绪标志并启动 8 秒智能断流切源看门狗
    playbackReadyRef.current = false;
    if (failoverTimerRef.current) {
      clearTimeout(failoverTimerRef.current);
      failoverTimerRef.current = null;
    }
    failoverTimerRef.current = setTimeout(() => {
      if (!playbackReadyRef.current) {
        tryAutoFailover('当前线路起播超时');
      }
    }, 8500);

    // 检测是否为WebKit浏览器
    const isWebkit =
      typeof window !== 'undefined' &&
      typeof (window as any).webkitConvertPointFromNodeToPage === 'function';

    // 非WebKit浏览器且播放器已存在，使用switch方法切换
    if (!isWebkit && artPlayerRef.current) {
      artPlayerRef.current.switch = videoUrl;
      artPlayerRef.current.title = `${videoTitle} - 第${
        currentEpisodeIndex + 1
      }集`;
      artPlayerRef.current.poster = videoCover;
      if (artPlayerRef.current?.video) {
        ensureVideoSource(
          artPlayerRef.current.video as HTMLVideoElement,
          videoUrl
        );
      }
      return;
    }

    // WebKit浏览器或首次创建：销毁之前的播放器实例并创建新的
    if (artPlayerRef.current) {
      cleanupPlayer();
    }

    try {
      // 创建新的播放器实例
      Artplayer.PLAYBACK_RATE = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
      Artplayer.USE_RAF = false;
      Artplayer.FULLSCREEN_WEB_IN_BODY = true;

      artPlayerRef.current = new Artplayer({
        container: artRef.current,
        url: videoUrl,
        poster: videoCover,
        volume: 0.7,
        isLive: false,
        muted: false,
        autoplay: true,
        pip: true,
        autoSize: false,
        autoMini: false,
        screenshot: false,
        setting: true,
        loop: false,
        flip: false,
        playbackRate: true,
        aspectRatio: false,
        fullscreen: true,
        fullscreenWeb: true,
        subtitleOffset: false,
        miniProgressBar: false,
        mutex: true,
        playsInline: true,
        autoPlayback: false,
        airplay: true,
        theme: '#E50914',
        lang: 'zh-cn',
        hotkey: false,
        fastForward: true,
        autoOrientation: true,
        lock: true,
        moreVideoAttr: {
          crossOrigin: 'anonymous',
        },
        // HLS 支持配置
        customType: {
          m3u8: function (video: HTMLVideoElement, url: string) {
            if (!Hls) {
              console.error('HLS.js 未加载');
              return;
            }

            if (video.hls) {
              video.hls.destroy();
            }
            const hls = new Hls({
              debug: false, // 关闭日志
              enableWorker: true, // WebWorker 解码，降低主线程压力
              lowLatencyMode: false, // 点播无需低延迟，关闭后缓冲更充足，弱网下不易卡顿
              startFragPrefetch: true, // 提前预取下一分片，显著减少弱网衔接卡顿

              /* 缓冲/内存相关 */
              maxBufferLength: 60, // 前向缓冲最大 60s，出网带宽小的源可提前缓冲，减少卡顿
              maxMaxBufferLength: 120, // 网络较差时允许缓冲区扩大到 120s
              backBufferLength: 30, // 仅保留 30s 已播放内容，避免内存占用
              maxBufferSize: 100 * 1000 * 1000, // 约 100MB，超出后触发清理

              /* 大陆弱网容错与微卡顿自动跨越 */
              manifestLoadingTimeOut: 10000,
              manifestLoadingMaxRetry: 3,
              fragLoadingTimeOut: 15000,
              fragLoadingMaxRetry: 4,
              fragLoadingRetryDelay: 600,
              nudgeOffset: 0.2,
              nudgeMaxRetry: 5,
              highBufferWatchdogPeriod: 2,

              /* 自定义loader */
              loader: blockAdEnabledRef.current
                ? CustomHlsJsLoader
                : Hls.DefaultConfig.loader,
            });

            hls.loadSource(url);
            hls.attachMedia(video);
            video.hls = hls;

            ensureVideoSource(video, url);

            let fatalNetworkRetries = 0;
            hls.on(Hls.Events.ERROR, function (event: any, data: any) {
              console.error('HLS Error:', event, data);
              if (data.fatal) {
                switch (data.type) {
                  case Hls.ErrorTypes.NETWORK_ERROR:
                    fatalNetworkRetries += 1;
                    if (!playbackReadyRef.current && fatalNetworkRetries >= 2) {
                      hls.destroy();
                      tryAutoFailover('当前线路连接失败');
                      return;
                    }
                    console.log('网络错误，尝试恢复...');
                    hls.startLoad();
                    break;
                  case Hls.ErrorTypes.MEDIA_ERROR:
                    console.log('媒体错误，尝试恢复...');
                    hls.recoverMediaError();
                    break;
                  default:
                    console.log('无法恢复的错误');
                    hls.destroy();
                    setIsVideoLoading(false);
                    if (!playbackReadyRef.current) {
                      tryAutoFailover('当前线路解析失败');
                    }
                    break;
                }
              }
            });
          },
        },
        icons: {
          loading:
            '<svg width="44" height="44" viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg"><circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="3"/><path d="M22 4a18 18 0 0 1 18 18" fill="none" stroke="#E50914" stroke-width="3" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 22 22" to="360 22 22" dur="0.85s" repeatCount="indefinite"/></path></svg>',
        },
        settings: [
          {
            html: '去广告',
            icon: '<text x="50%" y="50%" font-size="20" font-weight="bold" text-anchor="middle" dominant-baseline="middle" fill="#ffffff">AD</text>',
            tooltip: blockAdEnabled ? '已开启' : '已关闭',
            onClick() {
              const newVal = !blockAdEnabled;
              try {
                localStorage.setItem('enable_blockad', String(newVal));
                if (artPlayerRef.current) {
                  resumeTimeRef.current = artPlayerRef.current.currentTime;
                  if (
                    artPlayerRef.current.video &&
                    artPlayerRef.current.video.hls
                  ) {
                    artPlayerRef.current.video.hls.destroy();
                  }
                  artPlayerRef.current.destroy();
                  artPlayerRef.current = null;
                }
                setBlockAdEnabled(newVal);
              } catch (_) {
                // ignore
              }
              return newVal ? '当前开启' : '当前关闭';
            },
          },
          {
            name: '跳过片头片尾',
            html: '跳过片头片尾',
            switch: skipConfigRef.current.enable,
            onSwitch: function (item) {
              const newConfig = {
                ...skipConfigRef.current,
                enable: !item.switch,
              };
              handleSkipConfigChange(newConfig);
              return !item.switch;
            },
          },
          {
            html: '删除跳过配置',
            onClick: function () {
              handleSkipConfigChange({
                enable: false,
                intro_time: 0,
                outro_time: 0,
              });
              return '';
            },
          },
          {
            name: '设置片头',
            html: '设置片头',
            icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="12" r="2" fill="#ffffff"/><path d="M9 12L17 12" stroke="#ffffff" stroke-width="2"/><path d="M17 6L17 18" stroke="#ffffff" stroke-width="2"/></svg>',
            tooltip:
              skipConfigRef.current.intro_time === 0
                ? '设置片头时间'
                : `${formatTime(skipConfigRef.current.intro_time)}`,
            onClick: function () {
              const currentTime = artPlayerRef.current?.currentTime || 0;
              if (currentTime > 0) {
                const newConfig = {
                  ...skipConfigRef.current,
                  intro_time: currentTime,
                };
                handleSkipConfigChange(newConfig);
                return `${formatTime(currentTime)}`;
              }
            },
          },
          {
            name: '设置片尾',
            html: '设置片尾',
            icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 6L7 18" stroke="#ffffff" stroke-width="2"/><path d="M7 12L15 12" stroke="#ffffff" stroke-width="2"/><circle cx="19" cy="12" r="2" fill="#ffffff"/></svg>',
            tooltip:
              skipConfigRef.current.outro_time >= 0
                ? '设置片尾时间'
                : `-${formatTime(-skipConfigRef.current.outro_time)}`,
            onClick: function () {
              const outroTime =
                -(
                  artPlayerRef.current?.duration -
                  artPlayerRef.current?.currentTime
                ) || 0;
              if (outroTime < 0) {
                const newConfig = {
                  ...skipConfigRef.current,
                  outro_time: outroTime,
                };
                handleSkipConfigChange(newConfig);
                return `-${formatTime(-outroTime)}`;
              }
            },
          },
        ],
        // 控制栏配置
        controls: [
          {
            position: 'left',
            index: 13,
            html: '<i class="art-icon flex"><svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" fill="currentColor"/></svg></i>',
            tooltip: '播放下一集',
            click: function () {
              handleNextEpisode();
            },
          },
        ],
      });

      // 监听播放器事件
      artPlayerRef.current.on('ready', () => {
        setError(null);

        // 播放器就绪后，如果正在播放则请求 Wake Lock
        if (artPlayerRef.current && !artPlayerRef.current.paused) {
          requestWakeLock();
        }
      });

      // 监听播放状态变化，控制 Wake Lock
      artPlayerRef.current.on('play', () => {
        requestWakeLock();
      });

      artPlayerRef.current.on('pause', () => {
        releaseWakeLock();
        saveCurrentPlayProgress();
      });

      // 如果播放器初始化时已经在播放状态，则请求 Wake Lock
      if (artPlayerRef.current && !artPlayerRef.current.paused) {
        requestWakeLock();
      }

      artPlayerRef.current.on('video:volumechange', () => {
        lastVolumeRef.current = artPlayerRef.current.volume;
      });
      artPlayerRef.current.on('video:ratechange', () => {
        lastPlaybackRateRef.current = artPlayerRef.current.playbackRate;
      });

      // 监听视频可播放事件，这时恢复播放进度更可靠
      artPlayerRef.current.on('video:canplay', () => {
        playbackReadyRef.current = true;
        if (failoverTimerRef.current) {
          clearTimeout(failoverTimerRef.current);
          failoverTimerRef.current = null;
        }

        // 若存在需要恢复的播放进度，则跳转
        if (resumeTimeRef.current && resumeTimeRef.current > 0) {
          try {
            const duration = artPlayerRef.current.duration || 0;
            let target = resumeTimeRef.current;
            if (duration && target >= duration - 2) {
              target = Math.max(0, duration - 5);
            }
            artPlayerRef.current.currentTime = target;
            console.log('成功恢复播放进度到:', resumeTimeRef.current);
          } catch (err) {
            console.warn('恢复播放进度失败:', err);
          }
        }
        resumeTimeRef.current = null;

        setTimeout(() => {
          if (
            Math.abs(artPlayerRef.current.volume - lastVolumeRef.current) > 0.01
          ) {
            artPlayerRef.current.volume = lastVolumeRef.current;
          }
          if (
            Math.abs(
              artPlayerRef.current.playbackRate - lastPlaybackRateRef.current
            ) > 0.01 &&
            isWebkit
          ) {
            artPlayerRef.current.playbackRate = lastPlaybackRateRef.current;
          }
          artPlayerRef.current.notice.show = '';
        }, 0);

        // 隐藏换源加载状态
        setIsVideoLoading(false);
      });

      // 监听视频时间更新事件，实现跳过片头片尾
      artPlayerRef.current.on('video:timeupdate', () => {
        if (!skipConfigRef.current.enable) return;

        const currentTime = artPlayerRef.current.currentTime || 0;
        const duration = artPlayerRef.current.duration || 0;
        const now = Date.now();

        // 限制跳过检查频率为1.5秒一次
        if (now - lastSkipCheckRef.current < 1500) return;
        lastSkipCheckRef.current = now;

        // 跳过片头
        if (
          skipConfigRef.current.intro_time > 0 &&
          currentTime < skipConfigRef.current.intro_time
        ) {
          artPlayerRef.current.currentTime = skipConfigRef.current.intro_time;
          artPlayerRef.current.notice.show = `已跳过片头 (${formatTime(
            skipConfigRef.current.intro_time
          )})`;
        }

        // 跳过片尾
        if (
          skipConfigRef.current.outro_time < 0 &&
          duration > 0 &&
          currentTime >
            artPlayerRef.current.duration + skipConfigRef.current.outro_time
        ) {
          if (
            currentEpisodeIndexRef.current <
            (detailRef.current?.episodes?.length || 1) - 1
          ) {
            handleNextEpisode();
          } else {
            artPlayerRef.current.pause();
          }
          artPlayerRef.current.notice.show = `已跳过片尾 (${formatTime(
            skipConfigRef.current.outro_time
          )})`;
        }
      });

      artPlayerRef.current.on('error', (err: any) => {
        console.error('播放器错误:', err);
        if (artPlayerRef.current.currentTime > 0) {
          return;
        }
      });

      // 监听视频播放结束事件：释放 Wake Lock 并开启网飞式 5 秒下一集倒计时
      artPlayerRef.current.on('video:ended', () => {
        releaseWakeLock();

        const d = detailRef.current;
        const idx = currentEpisodeIndexRef.current;
        if (d && d.episodes && idx < d.episodes.length - 1) {
          setNearEndPrompt(false);
          setNextEpCountdown(5);
        }
      });

      artPlayerRef.current.on('video:timeupdate', () => {
        const now = Date.now();
        let interval = 5000;
        if (process.env.NEXT_PUBLIC_STORAGE_TYPE === 'upstash') {
          interval = 20000;
        }
        if (now - lastSaveTimeRef.current > interval) {
          saveCurrentPlayProgress();
          lastSaveTimeRef.current = now;
        }

        // 剧集尾声 12 秒内浮现「即将播放下一集」轻提示胶囊
        const player = artPlayerRef.current;
        const d = detailRef.current;
        const idx = currentEpisodeIndexRef.current;
        if (
          player &&
          d &&
          d.episodes &&
          idx < d.episodes.length - 1 &&
          !nextEpDismissedRef.current
        ) {
          const dur = player.duration || 0;
          const cur = player.currentTime || 0;
          const rem = dur - cur;
          if (dur > 90 && rem <= 12 && rem > 0.5) {
            setNearEndPrompt(true);
          } else if (rem > 14) {
            setNearEndPrompt(false);
          }
        }
      });

      if (artPlayerRef.current?.video) {
        ensureVideoSource(
          artPlayerRef.current.video as HTMLVideoElement,
          videoUrl
        );
      }
    } catch (err) {
      console.error('创建播放器失败:', err);
      setError('播放器初始化失败');
    }
  }, [Artplayer, Hls, videoUrl, loading, blockAdEnabled]);

  // 当组件卸载时清理定时器、Wake Lock 和播放器资源
  useEffect(() => {
    return () => {
      // 清理定时器
      if (saveIntervalRef.current) {
        clearInterval(saveIntervalRef.current);
      }
      if (failoverTimerRef.current) {
        clearTimeout(failoverTimerRef.current);
      }
      if (stageToastTimerRef.current) {
        clearTimeout(stageToastTimerRef.current);
      }

      // 释放 Wake Lock
      releaseWakeLock();

      // 销毁播放器实例
      cleanupPlayer();
    };
  }, []);

  if (error && !loading) {
    return (
      <PageLayout activePath='/play'>
        <div className='flex items-center justify-center min-h-[calc(100vh-5rem)] px-4'>
          <div className='w-full max-w-md rounded-2xl bg-white dark:bg-[#18181b] border border-black/[0.06] dark:border-white/[0.08] p-8 text-center shadow-2xl'>
            <div className='w-14 h-14 mx-auto mb-5 rounded-full bg-[#E50914]/10 border border-[#E50914]/20 flex items-center justify-center'>
              <AlertCircle
                className='w-7 h-7 text-[#E50914]'
                strokeWidth={1.75}
              />
            </div>
            <h2 className='text-xl font-bold tracking-tight text-gray-900 dark:text-white mb-2'>
              无法加载当前影片
            </h2>
            <p className='text-sm text-gray-500 dark:text-white/55 mb-6 leading-relaxed'>
              {error}
            </p>
            <div className='flex flex-col sm:flex-row gap-3'>
              <button
                onClick={() =>
                  videoTitle
                    ? router.push(`/search?q=${encodeURIComponent(videoTitle)}`)
                    : router.back()
                }
                className='flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#E50914] hover:bg-[#f6121d] text-white rounded-lg text-sm font-semibold transition-all shadow-lg'
              >
                <Search className='w-4 h-4' strokeWidth={1.75} />
                <span>{videoTitle ? '重新检索片源' : '返回上页'}</span>
              </button>
              <button
                onClick={() => window.location.reload()}
                className='flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-black/5 hover:bg-black/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-gray-800 dark:text-white/85 rounded-lg text-sm font-medium transition-colors'
              >
                <RotateCcw className='w-4 h-4' strokeWidth={1.75} />
                <span>刷新重试</span>
              </button>
            </div>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout activePath='/play'>
      {/* VisionOS 影院熄灯全屏空间暗幕 */}
      {theaterLightsOff && (
        <div
          onClick={() => setTheaterLightsOff(false)}
          className='fixed inset-0 bg-black/95 backdrop-blur-md z-40 transition-opacity duration-500 cursor-pointer'
        >
          <div className='fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none'>
            <span className='inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.08] border border-white/12 text-[11px] font-medium tracking-wider text-white/60 backdrop-blur-xl'>
              空间影院模式 · 按 L 或点击空白处开灯
            </span>
          </div>
        </div>
      )}

      <div className='max-w-[1600px] mx-auto w-full px-4 sm:px-8 lg:px-12 py-4 sm:py-6 space-y-5'>
        {/* 第一行：影片标题 + 影院模式控制 */}
        <div className='flex items-center justify-between gap-4'>
          <div className='min-w-0 flex items-baseline gap-2.5'>
            <h1 className='text-lg sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white truncate'>
              {videoTitle ? he.decode(videoTitle) : '正在载入影片'}
            </h1>
            {totalEpisodes > 1 && (
              <span className='text-xs sm:text-sm font-medium text-gray-500 dark:text-white/50 flex-shrink-0'>
                {detail?.episodes_titles?.[currentEpisodeIndex] ||
                  `第 ${currentEpisodeIndex + 1} 集`}
              </span>
            )}
          </div>

          {/* 桌面端控制组：快捷键指南 + 影院熄灯 + 选集折叠 */}
          <div className='hidden lg:flex items-center gap-2.5 flex-shrink-0'>
            <button
              type='button'
              onClick={() => setShowShortcutsModal(true)}
              className='flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/90 hover:bg-white dark:bg-[#1c1c1f] dark:hover:bg-[#26262a] text-gray-600 dark:text-white/65 hover:text-gray-900 dark:hover:text-white border border-black/[0.08] dark:border-white/[0.08] transition-all'
              title='键盘快捷键 (?)'
            >
              <Keyboard className='w-3.5 h-3.5' strokeWidth={1.75} />
              <span>快捷键</span>
            </button>

            <button
              type='button'
              onClick={() => {
                const next = !theaterLightsOff;
                setTheaterLightsOff(next);
                if (next) setIsEpisodeSelectorCollapsed(true);
              }}
              className={`relative z-50 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 ${
                theaterLightsOff
                  ? 'bg-[#E50914] text-white border-[#E50914] shadow-[0_0_20px_rgba(229,9,20,0.45)]'
                  : 'bg-white/90 hover:bg-white dark:bg-[#1c1c1f] dark:hover:bg-[#26262a] text-gray-700 dark:text-white/80 border-black/[0.08] dark:border-white/[0.08]'
              }`}
              title={theaterLightsOff ? '退出影院熄灯模式' : '开启影院熄灯模式'}
            >
              {theaterLightsOff ? (
                <>
                  <Lamp className='w-3.5 h-3.5' strokeWidth={1.75} />
                  <span>开灯</span>
                </>
              ) : (
                <>
                  <LampFloor className='w-3.5 h-3.5' strokeWidth={1.75} />
                  <span>影院熄灯</span>
                </>
              )}
            </button>

            <button
              onClick={() =>
                setIsEpisodeSelectorCollapsed(!isEpisodeSelectorCollapsed)
              }
              className='group flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white dark:bg-[#1c1c1f] dark:hover:bg-[#26262a] border border-black/[0.08] dark:border-white/[0.08] shadow-sm transition-all duration-200'
              title={
                isEpisodeSelectorCollapsed ? '显示选集面板' : '隐藏选集面板'
              }
            >
              <svg
                className={`w-3.5 h-3.5 text-gray-500 dark:text-white/60 transition-transform duration-200 ${
                  isEpisodeSelectorCollapsed ? 'rotate-180' : 'rotate-0'
                }`}
                fill='none'
                stroke='currentColor'
                viewBox='0 0 24 24'
              >
                <path
                  strokeLinecap='round'
                  strokeLinejoin='round'
                  strokeWidth='2'
                  d='M9 5l7 7-7 7'
                />
              </svg>
              <span className='text-xs font-medium text-gray-700 dark:text-white/80'>
                {isEpisodeSelectorCollapsed ? '展开面板' : '收起面板'}
              </span>
            </button>
          </div>
        </div>

        {/* 第二行：标准 16:9 影院播放器与等高侧栏 */}
        <div
          className={`grid grid-cols-1 gap-5 items-stretch ${
            isEpisodeSelectorCollapsed ? '' : 'lg:grid-cols-12'
          }`}
        >
          {/* 16:9 播放器主舞台（含影院环境背光 Ambilight + 自动切源提示 + 片尾下一集浮窗） */}
          <div
            className={`relative ${
              isEpisodeSelectorCollapsed
                ? 'max-w-[1380px] mx-auto w-full'
                : 'lg:col-span-8 xl:col-span-9'
            }`}
          >
            {/* 柔和影院氛围背光 Ambilight（熄灯空间模式下柔和漫射绽放） */}
            {videoCover && (
              <div
                aria-hidden='true'
                className={`hidden dark:block pointer-events-none absolute -inset-6 rounded-3xl overflow-hidden transition-all duration-700 ${
                  theaterLightsOff
                    ? 'opacity-45 scale-105 z-40'
                    : 'opacity-30 scale-100 z-0'
                }`}
              >
                <img
                  src={processImageUrl(videoCover)}
                  alt=''
                  referrerPolicy='no-referrer'
                  className='w-full h-full object-cover blur-3xl scale-115 saturate-150'
                />
              </div>
            )}

            <div
              className={`relative w-full aspect-video rounded-xl overflow-hidden bg-black ring-1 ring-black/10 dark:ring-white/[0.08] shadow-[0_28px_90px_rgba(0,0,0,0.9)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                theaterLightsOff ? 'z-50 cinema-spatial-stage' : 'z-10'
              }`}
            >
              {/* 空间模式顶部极细玻璃高光边 */}
              {theaterLightsOff && (
                <div className='pointer-events-none absolute inset-x-0 top-0 h-px z-[510] bg-gradient-to-r from-transparent via-white/45 to-transparent' />
              )}
              <div ref={artRef} className='w-full h-full bg-black' />

              {/* 左上角极简画内轻提示（如智能自动切源 / 熄灯提示） */}
              {stageToast && (
                <div className='pointer-events-none absolute top-4 left-4 z-[520] flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 backdrop-blur-xl border border-white/15 text-xs font-medium text-white/95 shadow-2xl animate-cinema-fade'>
                  <Sparkles className='w-3.5 h-3.5 text-[#E50914] flex-shrink-0' />
                  <span>{stageToast}</span>
                </div>
              )}

              {/* 右下角网飞式「即将播放下一集」倒计时浮窗 */}
              {(nextEpCountdown !== null || nearEndPrompt) &&
                totalEpisodes > 1 &&
                currentEpisodeIndex < totalEpisodes - 1 && (
                  <div className='absolute bottom-14 right-4 sm:right-6 z-[530] w-[260px] sm:w-[300px] rounded-xl bg-[#161619]/92 backdrop-blur-2xl border border-white/[0.12] p-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.9)] animate-cinema-fade'>
                    <div className='flex items-start justify-between gap-2 mb-2.5'>
                      <div className='min-w-0'>
                        <p className='text-[11px] font-semibold tracking-wider uppercase text-white/45'>
                          {nextEpCountdown !== null
                            ? `${nextEpCountdown} 秒后自动续播`
                            : '即将播放下一集'}
                        </p>
                        <p className='text-sm font-bold text-white truncate mt-0.5'>
                          {detail?.episodes_titles?.[currentEpisodeIndex + 1] ||
                            `第 ${currentEpisodeIndex + 2} 集`}
                        </p>
                      </div>
                      <button
                        type='button'
                        aria-label='取消自动下一集'
                        onClick={() => {
                          setNextEpCountdown(null);
                          setNearEndPrompt(false);
                          setNextEpDismissed(true);
                        }}
                        className='w-6 h-6 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0'
                      >
                        <X className='w-3.5 h-3.5' />
                      </button>
                    </div>
                    <div className='flex items-center gap-2'>
                      <button
                        type='button'
                        onClick={() => handleNextEpisode()}
                        className='flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-white hover:bg-white/90 text-black text-xs font-bold transition-all active:scale-95'
                      >
                        <Play className='w-3.5 h-3.5 fill-black' />
                        <span>立即播放</span>
                      </button>
                      <button
                        type='button'
                        onClick={() => {
                          setNextEpCountdown(null);
                          setNearEndPrompt(false);
                          setNextEpDismissed(true);
                        }}
                        className='px-3 py-2 rounded-md bg-white/[0.08] hover:bg-white/[0.15] text-white/80 text-xs font-medium transition-colors'
                      >
                        留在当前
                      </button>
                    </div>
                  </div>
                )}

              {/* 极简画内缓冲蒙层（无 Emoji、零阻塞） */}
              {(loading || isVideoLoading) && (
                <div className='absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[500] transition-opacity duration-300'>
                  <div className='flex flex-col items-center gap-3.5 px-6'>
                    <div className='w-9 h-9 rounded-full border-2 border-white/15 border-t-[#E50914] animate-spin' />
                    <p className='text-xs tracking-[0.14em] text-white/70 font-medium'>
                      {loading
                        ? '正在接入最佳片源'
                        : videoLoadingStage === 'sourceChanging'
                        ? '正在切换线路'
                        : '正在缓冲画面'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 右侧等高选集/换源面板 */}
          {!isEpisodeSelectorCollapsed && (
            <div className='lg:col-span-4 xl:col-span-3 h-[420px] lg:h-auto lg:relative'>
              <div className='h-full lg:absolute lg:inset-0'>
                <EpisodeSelector
                  totalEpisodes={totalEpisodes}
                  episodes_titles={detail?.episodes_titles || []}
                  value={currentEpisodeIndex + 1}
                  onChange={handleEpisodeChange}
                  onSourceChange={handleSourceChange}
                  currentSource={currentSource}
                  currentId={currentId}
                  videoTitle={searchTitle || videoTitle}
                  availableSources={availableSources}
                  sourceSearchLoading={sourceSearchLoading}
                  sourceSearchError={sourceSearchError}
                  precomputedVideoInfo={precomputedVideoInfo}
                  isMainPlayerReady={!loading && !isVideoLoading}
                />
              </div>
            </div>
          )}
        </div>

        {/* 第三行：极简流媒体详情卡 */}
        <div className='rounded-xl bg-white/80 dark:bg-[#18181b]/90 border border-black/[0.06] dark:border-white/[0.07] p-5 sm:p-6 flex gap-5 items-start'>
          {videoCover && (
            <div className='hidden sm:block w-20 aspect-[2/3] rounded-lg overflow-hidden flex-shrink-0 ring-1 ring-black/10 dark:ring-white/10 bg-[#222226]'>
              <img
                src={processImageUrl(videoCover)}
                alt={videoTitle}
                className='w-full h-full object-cover'
              />
            </div>
          )}

          <div className='flex-1 min-w-0 space-y-3'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <div className='flex items-center gap-3 min-w-0'>
                <h2 className='text-xl sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-white truncate'>
                  {videoTitle ? he.decode(videoTitle) : '影片详情'}
                </h2>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleFavorite();
                  }}
                  aria-label={favorited ? '取消收藏' : '加入片单'}
                  className='flex-shrink-0 hover:scale-110 active:scale-95 transition-transform'
                >
                  <FavoriteIcon filled={favorited} />
                </button>
              </div>

              {videoDoubanId !== 0 && (
                <div className='flex items-center gap-2'>
                  <button
                    type='button'
                    onClick={() =>
                      openQuickView({
                        id: videoDoubanId.toString(),
                        kind: totalEpisodes > 1 ? 'tv' : 'movie',
                        title: videoTitle ? he.decode(videoTitle) : '',
                        poster: videoCover,
                        year: detail?.year || videoYear,
                      })
                    }
                    className='inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-xs font-medium text-gray-700 dark:text-white/80 transition-colors'
                  >
                    <Info className='w-3 h-3 text-[#E50914]' strokeWidth={2} />
                    <span>影展资料与推荐</span>
                  </button>
                  <a
                    href={`https://movie.douban.com/subject/${videoDoubanId.toString()}`}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-xs font-medium text-gray-600 dark:text-white/70 transition-colors'
                  >
                    <span>豆瓣原页</span>
                    <ExternalLink className='w-3 h-3' strokeWidth={1.75} />
                  </a>
                </div>
              )}
            </div>

            <div className='flex flex-wrap items-center gap-2 text-xs'>
              {(detail?.year || videoYear) && (
                <span className='px-2 py-0.5 rounded bg-black/5 dark:bg-white/[0.06] text-gray-700 dark:text-white/75 font-medium'>
                  {detail?.year || videoYear}
                </span>
              )}
              {detail?.class && (
                <span className='px-2 py-0.5 rounded bg-black/5 dark:bg-white/[0.06] text-gray-700 dark:text-white/75'>
                  {detail.class}
                </span>
              )}
              {detail?.type_name && (
                <span className='px-2 py-0.5 rounded bg-black/5 dark:bg-white/[0.06] text-gray-700 dark:text-white/75'>
                  {detail.type_name}
                </span>
              )}
              {detail?.source_name && (
                <span className='px-2 py-0.5 rounded bg-[#E50914]/10 border border-[#E50914]/25 text-[#E50914] font-medium'>
                  当前线路：{detail.source_name}
                </span>
              )}
            </div>

            {detail?.desc && (
              <p
                className='text-sm leading-relaxed text-gray-600 dark:text-white/60 line-clamp-4 sm:line-clamp-none'
                style={{ whiteSpace: 'pre-line' }}
              >
                {he.decode(detail.desc.replace(/<[^>]+>/g, '').trim())}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 极简影院快捷键指南浮层 (? 键呼出) */}
      {showShortcutsModal && (
        <div
          className='fixed inset-0 z-[880] flex items-center justify-center p-4'
          role='dialog'
          aria-modal='true'
          aria-label='放映厅键盘快捷键'
        >
          <div
            className='fixed inset-0 bg-black/70 backdrop-blur-md'
            onClick={() => setShowShortcutsModal(false)}
          />
          <div className='relative z-10 w-full max-w-md rounded-2xl bg-white dark:bg-[#161619] border border-black/[0.08] dark:border-white/[0.09] p-6 shadow-2xl animate-cinema-fade'>
            <div className='flex items-center justify-between mb-5'>
              <div className='flex items-center gap-2.5'>
                <span className='w-1 h-5 rounded-full bg-[#E50914]' />
                <h3 className='text-base font-bold text-gray-900 dark:text-white'>
                  放映厅快捷键
                </h3>
              </div>
              <button
                type='button'
                onClick={() => setShowShortcutsModal(false)}
                className='w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-800 hover:bg-black/5 dark:text-white/50 dark:hover:text-white dark:hover:bg-white/10 transition-colors'
              >
                <X className='w-4 h-4' />
              </button>
            </div>
            <div className='space-y-2.5 text-sm'>
              {[
                { key: 'Space', label: '播放 / 暂停' },
                { key: '← / →', label: '快退 / 快进 10 秒' },
                { key: '↑ / ↓', label: '调节音量' },
                { key: 'M', label: '静音 / 取消静音' },
                { key: 'F', label: '进入 / 退出全屏' },
                { key: 'L', label: '影院熄灯模式' },
                { key: 'Alt + ← / →', label: '切换上一集 / 下一集' },
                { key: '⌘K / Ctrl+K', label: '全局极速搜片' },
              ].map((item) => (
                <div
                  key={item.key}
                  className='flex items-center justify-between py-2 border-b border-black/[0.05] dark:border-white/[0.06] last:border-0'
                >
                  <span className='text-gray-600 dark:text-white/75'>
                    {item.label}
                  </span>
                  <kbd className='px-2 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.07] dark:border-white/10 text-xs font-mono font-semibold text-gray-800 dark:text-white/90'>
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
            <p className='mt-4 text-[11px] text-gray-400 dark:text-white/35 flex items-center gap-1.5'>
              <SkipForward className='w-3.5 h-3.5 text-[#E50914]' />
              <span>播放遇阻时将自动尝试为您切换至下一个可用高清源</span>
            </p>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

// FavoriteIcon 组件
const FavoriteIcon = ({ filled }: { filled: boolean }) => {
  if (filled) {
    return (
      <svg
        className='h-7 w-7'
        viewBox='0 0 24 24'
        xmlns='http://www.w3.org/2000/svg'
      >
        <path
          d='M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z'
          fill='#ef4444' /* Tailwind red-500 */
          stroke='#ef4444'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </svg>
    );
  }
  return (
    <Heart className='h-7 w-7 stroke-[1] text-gray-600 dark:text-gray-300' />
  );
};

export default function PlayPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <PlayPageClient />
    </Suspense>
  );
}
