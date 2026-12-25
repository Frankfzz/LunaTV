/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps, no-console */

'use client';

import he from 'he';
import { ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import {
  BangumiCalendarData,
  GetBangumiCalendarData,
} from '@/lib/bangumi.client';
// 客户端收藏 API
import {
  clearAllFavorites,
  getAllFavorites,
  getAllPlayRecords,
  subscribeToDataUpdates,
} from '@/lib/db.client';
import { getDoubanCategories } from '@/lib/douban.client';
import { readSwrCache, writeSwrCache } from '@/lib/swr-cache';
import { DoubanItem } from '@/lib/types';

import CinemaFooter from '@/components/CinemaFooter';
import ContinueWatching from '@/components/ContinueWatching';
import CoverFlowShowcase from '@/components/CoverFlowShowcase';
import HeroBanner from '@/components/HeroBanner';
import PageLayout from '@/components/PageLayout';
import ScrollableRow from '@/components/ScrollableRow';
import { useSite } from '@/components/SiteProvider';
import Top10Row from '@/components/Top10Row';
import VideoCard from '@/components/VideoCard';

function HomeClient() {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab') === 'favorites' ? 'favorites' : 'home';
  const [activeTab, setActiveTab] = useState<'home' | 'favorites'>(urlTab);

  useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);
  const [hotMovies, setHotMovies] = useState<DoubanItem[]>([]);
  const [topRatedMovies, setTopRatedMovies] = useState<DoubanItem[]>([]);
  const [hotTvShows, setHotTvShows] = useState<DoubanItem[]>([]);
  const [hotVarietyShows, setHotVarietyShows] = useState<DoubanItem[]>([]);
  const [bangumiCalendarData, setBangumiCalendarData] = useState<
    BangumiCalendarData[]
  >([]);
  const [loading, setLoading] = useState(true);
  const { announcement } = useSite();

  const [showAnnouncement, setShowAnnouncement] = useState(false);

  // 检查公告弹窗状态
  useEffect(() => {
    if (typeof window !== 'undefined' && announcement) {
      const hasSeenAnnouncement = localStorage.getItem('hasSeenAnnouncement');
      if (hasSeenAnnouncement !== announcement) {
        setShowAnnouncement(true);
      } else {
        setShowAnnouncement(Boolean(!hasSeenAnnouncement && announcement));
      }
    }
  }, [announcement]);

  // 收藏夹数据
  type FavoriteItem = {
    id: string;
    source: string;
    title: string;
    poster: string;
    episodes: number;
    source_name: string;
    currentEpisode?: number;
    search_title?: string;
    origin?: 'vod' | 'live';
  };

  const [favoriteItems, setFavoriteItems] = useState<FavoriteItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    const FRESH_MS = 25 * 60 * 1000; // 25 分钟内视为新鲜，免重复请求

    // 1. 0ms 瞬时水合本地 SWR 缓存（刷新或从播放页返回即刻满屏呈现）
    const cMovies = readSwrCache<DoubanItem[]>('home_hot_movies');
    const cTopRated = readSwrCache<DoubanItem[]>('home_top_rated');
    const cTv = readSwrCache<DoubanItem[]>('home_hot_tv');
    const cVariety = readSwrCache<DoubanItem[]>('home_hot_variety');
    const cBangumi = readSwrCache<BangumiCalendarData[]>('home_bangumi');

    if (cMovies?.data?.length) setHotMovies(cMovies.data);
    if (cTopRated?.data?.length) setTopRatedMovies(cTopRated.data);
    if (cTv?.data?.length) setHotTvShows(cTv.data);
    if (cVariety?.data?.length) setHotVarietyShows(cVariety.data);
    if (cBangumi?.data?.length) setBangumiCalendarData(cBangumi.data);

    const hasWarmHero = Boolean(cMovies?.data?.length || cTv?.data?.length);
    if (hasWarmHero) {
      setLoading(false);
    } else {
      setLoading(true);
    }

    // 2. 渐进式非阻塞拉取：各栏目独立渲染，绝不被最慢的接口（如 Bangumi）拖住整页
    let heroUnlocked = hasWarmHero;
    const unlockHero = () => {
      if (!heroUnlocked && !cancelled) {
        heroUnlocked = true;
        setLoading(false);
      }
    };

    const tasks: Promise<unknown>[] = [];

    if (!cMovies || cMovies.ageMs > FRESH_MS) {
      tasks.push(
        getDoubanCategories({ kind: 'movie', category: '热门', type: '全部' })
          .then((res) => {
            if (!cancelled && res.code === 200 && res.list?.length) {
              setHotMovies(res.list);
              writeSwrCache('home_hot_movies', res.list);
              unlockHero();
            }
          })
          .catch((err) => console.error('获取热门电影失败:', err))
      );
    }

    if (!cTv || cTv.ageMs > FRESH_MS) {
      tasks.push(
        getDoubanCategories({ kind: 'tv', category: 'tv', type: 'tv' })
          .then((res) => {
            if (!cancelled && res.code === 200 && res.list?.length) {
              setHotTvShows(res.list);
              writeSwrCache('home_hot_tv', res.list);
              unlockHero();
            }
          })
          .catch((err) => console.error('获取热门剧集失败:', err))
      );
    }

    if (!cTopRated || cTopRated.ageMs > FRESH_MS) {
      tasks.push(
        getDoubanCategories({
          kind: 'movie',
          category: '豆瓣高分',
          type: '全部',
        })
          .then((res) => {
            if (!cancelled && res.code === 200 && res.list?.length) {
              setTopRatedMovies(res.list);
              writeSwrCache('home_top_rated', res.list);
            }
          })
          .catch((err) => console.error('获取豆瓣高分电影失败:', err))
      );
    }

    if (!cVariety || cVariety.ageMs > FRESH_MS) {
      tasks.push(
        getDoubanCategories({ kind: 'tv', category: 'show', type: 'show' })
          .then((res) => {
            if (!cancelled && res.code === 200 && res.list?.length) {
              setHotVarietyShows(res.list);
              writeSwrCache('home_hot_variety', res.list);
            }
          })
          .catch((err) => console.error('获取热门综艺失败:', err))
      );
    }

    if (!cBangumi || cBangumi.ageMs > FRESH_MS) {
      tasks.push(
        GetBangumiCalendarData()
          .then((list) => {
            if (!cancelled && list?.length) {
              setBangumiCalendarData(list);
              writeSwrCache('home_bangumi', list);
            }
          })
          .catch((err) => console.error('获取番剧日历失败:', err))
      );
    }

    if (tasks.length === 0) {
      setLoading(false);
    } else {
      Promise.allSettled(tasks).finally(() => {
        if (!cancelled) setLoading(false);
      });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // 处理收藏数据更新的函数
  const updateFavoriteItems = async (allFavorites: Record<string, any>) => {
    const allPlayRecords = await getAllPlayRecords();

    // 根据保存时间排序（从近到远）
    const sorted = Object.entries(allFavorites)
      .sort(([, a], [, b]) => b.save_time - a.save_time)
      .map(([key, fav]) => {
        const plusIndex = key.indexOf('+');
        const source = key.slice(0, plusIndex);
        const id = key.slice(plusIndex + 1);

        // 查找对应的播放记录，获取当前集数
        const playRecord = allPlayRecords[key];
        const currentEpisode = playRecord?.index;

        return {
          id,
          source,
          title: fav.title,
          year: fav.year,
          poster: fav.cover,
          episodes: fav.total_episodes,
          source_name: fav.source_name,
          currentEpisode,
          search_title: fav?.search_title,
          origin: fav?.origin,
        } as FavoriteItem;
      });
    setFavoriteItems(sorted);
  };

  // 当切换到收藏夹时加载收藏数据
  useEffect(() => {
    if (activeTab !== 'favorites') return;

    const loadFavorites = async () => {
      const allFavorites = await getAllFavorites();
      await updateFavoriteItems(allFavorites);
    };

    loadFavorites();

    // 监听收藏更新事件
    const unsubscribe = subscribeToDataUpdates(
      'favoritesUpdated',
      (newFavorites: Record<string, any>) => {
        updateFavoriteItems(newFavorites);
      }
    );

    return unsubscribe;
  }, [activeTab]);

  const handleCloseAnnouncement = (announcement: string) => {
    setShowAnnouncement(false);
    localStorage.setItem('hasSeenAnnouncement', announcement); // 记录已查看弹窗
  };

  return (
    <PageLayout activePath='/'>
      {/* 首页全屏网飞风 Hero Banner */}
      {activeTab === 'home' && (
        <HeroBanner movies={hotMovies} tvShows={hotTvShows} loading={loading} />
      )}

      <div
        className={`px-4 sm:px-10 lg:px-14 overflow-visible ${
          activeTab === 'home'
            ? '-mt-10 sm:-mt-16 relative z-20 pb-10'
            : 'pt-16 md:pt-24 pb-10'
        }`}
      >
        <div className='max-w-[1520px] mx-auto'>
          {activeTab === 'favorites' ? (
            // 收藏夹视图（5列大尺寸海报墙）
            <section className='mb-10'>
              <div className='mb-6 flex items-center justify-between'>
                <div className='flex items-center gap-2.5'>
                  <span className='w-1 h-6 rounded-full bg-[#E50914]' />
                  <h2 className='text-2xl font-black tracking-tight text-gray-900 dark:text-white'>
                    我的片单
                  </h2>
                </div>
                {favoriteItems.length > 0 && (
                  <button
                    className='text-sm text-gray-500 hover:text-[#E50914] dark:text-white/55 dark:hover:text-white transition-colors'
                    onClick={async () => {
                      await clearAllFavorites();
                      setFavoriteItems([]);
                    }}
                  >
                    清空片单
                  </button>
                )}
              </div>
              <div className='grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-x-4 sm:gap-x-7 gap-y-8 sm:gap-y-12'>
                {favoriteItems.map((item) => (
                  <div key={item.id + item.source} className='w-full'>
                    <VideoCard
                      query={item.search_title}
                      {...item}
                      from='favorite'
                      type={item.episodes > 1 ? 'tv' : ''}
                    />
                  </div>
                ))}
                {favoriteItems.length === 0 && (
                  <div className='col-span-full text-center text-gray-500 py-16 dark:text-white/45'>
                    片单还是空的，看到喜欢的影片点一下心形就能加入这里
                  </div>
                )}
              </div>
            </section>
          ) : (
            // 首页视图
            <>
              {/* Hero 下方极简分类直达胶囊条 */}
              <div className='mb-8 flex items-center gap-2 overflow-x-auto scrollbar-hide py-1'>
                {[
                  {
                    label: '豆瓣高分',
                    href: '/douban?type=movie&primary=豆瓣高分',
                  },
                  {
                    label: '最新热映',
                    href: '/douban?type=movie&primary=最新',
                  },
                  {
                    label: '华语佳片',
                    href: '/douban?type=movie&primary=热门&secondary=华语',
                  },
                  {
                    label: '欧美大片',
                    href: '/douban?type=movie&primary=热门&secondary=欧美',
                  },
                  {
                    label: '冷门佳片',
                    href: '/douban?type=movie&primary=冷门佳片',
                  },
                  {
                    label: '美剧热播',
                    href: '/douban?type=tv&primary=最近热门&secondary=tv_american',
                  },
                  {
                    label: '高分韩剧',
                    href: '/douban?type=tv&primary=最近热门&secondary=tv_korean',
                  },
                  {
                    label: '国产热剧',
                    href: '/douban?type=tv&primary=最近热门&secondary=tv_domestic',
                  },
                  {
                    label: '口碑纪录片',
                    href: '/douban?type=tv&primary=最近热门&secondary=tv_documentary',
                  },
                  { label: '新番放送', href: '/douban?type=anime' },
                ].map((chip) => (
                  <Link
                    key={chip.label}
                    href={chip.href}
                    className='flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/85 dark:bg-[#18181b]/90 hover:bg-white dark:hover:bg-[#242429] text-gray-700 dark:text-white/80 hover:text-[#E50914] dark:hover:text-white border border-black/[0.07] dark:border-white/[0.08] hover:border-[#E50914]/45 backdrop-blur-xl transition-all duration-200 shadow-sm'
                  >
                    {chip.label}
                  </Link>
                ))}
              </div>

              {/* 继续观看 */}
              <ContinueWatching />

              {/* 影院蓝光 3D 精选画廊（Cover Flow 立体展台 + 今晚看什么随心挑片） */}
              <CoverFlowShowcase
                topRatedMovies={topRatedMovies}
                hotMovies={hotMovies}
                hotTvShows={hotTvShows}
                loading={loading}
              />

              {/* 网飞招牌 TOP 10 榜单 */}
              <Top10Row
                title='今日热播电影榜'
                items={hotMovies}
                type='movie'
                loading={loading}
              />

              {/* 热门电影 */}
              <section className='mb-10'>
                <ScrollableRow
                  headerLeft={
                    <div className='flex items-center gap-2.5'>
                      <span className='w-1 h-5 rounded-full bg-[#E50914]' />
                      <h2 className='text-lg sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white'>
                        热门电影
                      </h2>
                    </div>
                  }
                  headerRight={
                    <Link
                      href='/douban?type=movie'
                      className='group/more flex items-center text-xs sm:text-sm font-medium text-gray-500 hover:text-[#E50914] dark:text-[#a3a3a3] dark:hover:text-white transition-colors'
                    >
                      探索全部
                      <ChevronRight className='w-4 h-4 ml-0.5 transition-transform group-hover/more:translate-x-0.5' />
                    </Link>
                  }
                >
                  {loading
                    ? Array.from({ length: 6 }).map((_, index) => (
                        <div
                          key={index}
                          className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                        >
                          <div className='relative aspect-[2/3] w-full overflow-hidden rounded-md cinema-shimmer' />
                          <div className='mt-2 h-3.5 w-3/4 rounded cinema-shimmer' />
                        </div>
                      ))
                    : hotMovies.map((movie, index) => (
                        <div
                          key={index}
                          className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                        >
                          <VideoCard
                            from='douban'
                            title={he.decode(movie.title || '')}
                            poster={movie.poster}
                            douban_id={Number(movie.id)}
                            rate={movie.rate}
                            year={movie.year}
                            type='movie'
                          />
                        </div>
                      ))}
                </ScrollableRow>
              </section>

              {/* 豆瓣高分口碑榜 */}
              {(loading || topRatedMovies.length > 0) && (
                <section className='mb-10 cinema-row-opt'>
                  <ScrollableRow
                    headerLeft={
                      <div className='flex items-center gap-2.5'>
                        <span className='w-1 h-5 rounded-full bg-[#E50914]' />
                        <h2 className='text-lg sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white'>
                          豆瓣高分口碑榜
                        </h2>
                      </div>
                    }
                    headerRight={
                      <Link
                        href='/douban?type=movie&primary=豆瓣高分'
                        className='group/more flex items-center text-xs sm:text-sm font-medium text-gray-500 hover:text-[#E50914] dark:text-[#a3a3a3] dark:hover:text-white transition-colors'
                      >
                        探索全部
                        <ChevronRight className='w-4 h-4 ml-0.5 transition-transform group-hover/more:translate-x-0.5' />
                      </Link>
                    }
                  >
                    {loading
                      ? Array.from({ length: 6 }).map((_, index) => (
                          <div
                            key={index}
                            className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                          >
                            <div className='relative aspect-[2/3] w-full overflow-hidden rounded-md cinema-shimmer' />
                            <div className='mt-2 h-3.5 w-3/4 rounded cinema-shimmer' />
                          </div>
                        ))
                      : topRatedMovies.map((movie, index) => (
                          <div
                            key={movie.id + '-' + index}
                            className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                          >
                            <VideoCard
                              from='douban'
                              title={he.decode(movie.title || '')}
                              poster={movie.poster}
                              douban_id={Number(movie.id)}
                              rate={movie.rate}
                              year={movie.year}
                              type='movie'
                            />
                          </div>
                        ))}
                  </ScrollableRow>
                </section>
              )}

              {/* 网飞招牌 TOP 10 剧集榜单 */}
              <Top10Row
                title='今日热播剧集榜'
                items={hotTvShows}
                type='tv'
                loading={loading}
              />

              {/* 热门剧集 */}
              <section className='mb-10 cinema-row-opt'>
                <ScrollableRow
                  headerLeft={
                    <div className='flex items-center gap-2.5'>
                      <span className='w-1 h-5 rounded-full bg-[#E50914]' />
                      <h2 className='text-lg sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white'>
                        热门剧集
                      </h2>
                    </div>
                  }
                  headerRight={
                    <Link
                      href='/douban?type=tv'
                      className='group/more flex items-center text-xs sm:text-sm font-medium text-gray-500 hover:text-[#E50914] dark:text-[#a3a3a3] dark:hover:text-white transition-colors'
                    >
                      探索全部
                      <ChevronRight className='w-4 h-4 ml-0.5 transition-transform group-hover/more:translate-x-0.5' />
                    </Link>
                  }
                >
                  {loading
                    ? Array.from({ length: 6 }).map((_, index) => (
                        <div
                          key={index}
                          className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                        >
                          <div className='relative aspect-[2/3] w-full overflow-hidden rounded-md cinema-shimmer' />
                          <div className='mt-2 h-3.5 w-3/4 rounded cinema-shimmer' />
                        </div>
                      ))
                    : hotTvShows.map((show, index) => (
                        <div
                          key={index}
                          className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                        >
                          <VideoCard
                            from='douban'
                            title={he.decode(show.title || '')}
                            poster={show.poster}
                            douban_id={Number(show.id)}
                            rate={show.rate}
                            year={show.year}
                            type='tv'
                          />
                        </div>
                      ))}
                </ScrollableRow>
              </section>

              {/* 每日新番放送 */}
              <section className='mb-10 cinema-row-opt'>
                <ScrollableRow
                  headerLeft={
                    <div className='flex items-center gap-2.5'>
                      <span className='w-1 h-5 rounded-full bg-[#E50914]' />
                      <h2 className='text-lg sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white'>
                        今日新番放送
                      </h2>
                    </div>
                  }
                  headerRight={
                    <Link
                      href='/douban?type=anime'
                      className='group/more flex items-center text-xs sm:text-sm font-medium text-gray-500 hover:text-[#E50914] dark:text-[#a3a3a3] dark:hover:text-white transition-colors'
                    >
                      探索全部
                      <ChevronRight className='w-4 h-4 ml-0.5 transition-transform group-hover/more:translate-x-0.5' />
                    </Link>
                  }
                >
                  {loading
                    ? Array.from({ length: 6 }).map((_, index) => (
                        <div
                          key={index}
                          className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                        >
                          <div className='relative aspect-[2/3] w-full overflow-hidden rounded-md cinema-shimmer' />
                          <div className='mt-2 h-3.5 w-3/4 rounded cinema-shimmer' />
                        </div>
                      ))
                    : (() => {
                        const today = new Date();
                        const weekdays = [
                          'Sun',
                          'Mon',
                          'Tue',
                          'Wed',
                          'Thu',
                          'Fri',
                          'Sat',
                        ];
                        const currentWeekday = weekdays[today.getDay()];

                        const todayAnimes =
                          bangumiCalendarData.find(
                            (item) => item.weekday.en === currentWeekday
                          )?.items || [];

                        return todayAnimes.map((anime, index) => (
                          <div
                            key={`${anime.id}-${index}`}
                            className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                          >
                            <VideoCard
                              from='douban'
                              title={he.decode(
                                anime.name_cn || anime.name || ''
                              )}
                              poster={
                                anime.images.large ||
                                anime.images.common ||
                                anime.images.medium ||
                                anime.images.small ||
                                anime.images.grid
                              }
                              douban_id={anime.id}
                              rate={anime.rating?.score?.toFixed(1) || ''}
                              year={anime.air_date?.split('-')?.[0] || ''}
                              isBangumi={true}
                            />
                          </div>
                        ));
                      })()}
                </ScrollableRow>
              </section>

              {/* 热门综艺 */}
              <section className='mb-10 cinema-row-opt'>
                <ScrollableRow
                  headerLeft={
                    <div className='flex items-center gap-2.5'>
                      <span className='w-1 h-5 rounded-full bg-[#E50914]' />
                      <h2 className='text-lg sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white'>
                        热门综艺
                      </h2>
                    </div>
                  }
                  headerRight={
                    <Link
                      href='/douban?type=show'
                      className='group/more flex items-center text-xs sm:text-sm font-medium text-gray-500 hover:text-[#E50914] dark:text-[#a3a3a3] dark:hover:text-white transition-colors'
                    >
                      探索全部
                      <ChevronRight className='w-4 h-4 ml-0.5 transition-transform group-hover/more:translate-x-0.5' />
                    </Link>
                  }
                >
                  {loading
                    ? Array.from({ length: 6 }).map((_, index) => (
                        <div
                          key={index}
                          className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                        >
                          <div className='relative aspect-[2/3] w-full overflow-hidden rounded-md cinema-shimmer' />
                          <div className='mt-2 h-3.5 w-3/4 rounded cinema-shimmer' />
                        </div>
                      ))
                    : hotVarietyShows.map((show, index) => (
                        <div
                          key={index}
                          className='min-w-[136px] w-[136px] sm:min-w-[215px] sm:w-[215px] lg:min-w-[240px] lg:w-[240px] flex-shrink-0'
                        >
                          <VideoCard
                            from='douban'
                            title={he.decode(show.title || '')}
                            poster={show.poster}
                            douban_id={Number(show.id)}
                            rate={show.rate}
                            year={show.year}
                            type='tv'
                          />
                        </div>
                      ))}
                </ScrollableRow>
              </section>
            </>
          )}
          <CinemaFooter />
        </div>
      </div>
      {announcement && showAnnouncement && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm dark:bg-black/70 p-4 transition-opacity duration-300 ${
            showAnnouncement ? '' : 'opacity-0 pointer-events-none'
          }`}
          onTouchStart={(e) => {
            // 如果点击的是背景区域，阻止触摸事件冒泡，防止背景滚动
            if (e.target === e.currentTarget) {
              e.preventDefault();
            }
          }}
          onTouchMove={(e) => {
            // 如果触摸的是背景区域，阻止触摸移动，防止背景滚动
            if (e.target === e.currentTarget) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
          onTouchEnd={(e) => {
            // 如果触摸的是背景区域，阻止触摸结束事件，防止背景滚动
            if (e.target === e.currentTarget) {
              e.preventDefault();
            }
          }}
          style={{
            touchAction: 'none', // 禁用所有触摸操作
          }}
        >
          <div
            className='w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#18181b] border border-black/[0.08] dark:border-white/[0.09] transform transition-all duration-300'
            onTouchMove={(e) => {
              // 允许公告内容区域正常滚动，阻止事件冒泡到外层
              e.stopPropagation();
            }}
            style={{
              touchAction: 'auto', // 允许内容区域的正常触摸操作
            }}
          >
            <div className='flex justify-between items-center mb-4'>
              <div className='flex items-center gap-2.5'>
                <span className='w-1 h-5 rounded-full bg-[#E50914]' />
                <h3 className='text-lg font-bold tracking-tight text-gray-900 dark:text-white'>
                  观影提示
                </h3>
              </div>
              <button
                type='button'
                onClick={() => handleCloseAnnouncement(announcement)}
                className='w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-black/5 dark:text-white/45 dark:hover:text-white dark:hover:bg-white/10 transition-colors'
                aria-label='关闭'
              >
                <X className='w-4 h-4' />
              </button>
            </div>
            <div className='mb-6'>
              <div className='relative overflow-hidden rounded-lg mb-4 bg-red-50/70 dark:bg-white/5 p-3'>
                <div className='absolute inset-y-0 left-0 w-1.5 bg-[#E50914]'></div>
                <p className='ml-3 text-gray-700 dark:text-gray-300 leading-relaxed text-sm'>
                  {announcement}
                </p>
              </div>
            </div>
            <button
              onClick={() => handleCloseAnnouncement(announcement)}
              className='w-full rounded-lg bg-[#E50914] hover:bg-[#f6121d] px-4 py-3 text-white font-semibold shadow-md hover:shadow-lg transition-all duration-200 active:scale-[0.98]'
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

export default function Home() {
  return (
    <Suspense>
      <HomeClient />
    </Suspense>
  );
}
