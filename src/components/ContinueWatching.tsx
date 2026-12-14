/* eslint-disable no-console */
'use client';

import he from 'he';
import { Play, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import type { PlayRecord } from '@/lib/db.client';
import {
  clearAllPlayRecords,
  deletePlayRecord,
  getAllPlayRecords,
  subscribeToDataUpdates,
} from '@/lib/db.client';
import { upgradeDoubanImageToHD } from '@/lib/douban.client';
import { processImageUrl } from '@/lib/utils';

import ScrollableRow from '@/components/ScrollableRow';

interface ContinueWatchingProps {
  className?: string;
}

type DedupedPlayRecord = PlayRecord & {
  key: string;
  allKeys: string[];
};

function formatRemaining(playTime: number, totalTime: number): string {
  if (!totalTime || totalTime <= 0 || !playTime || playTime <= 0) return '';
  const remainingSec = Math.max(0, totalTime - playTime);
  if (remainingSec < 60) return '即将看完';
  const mins = Math.ceil(remainingSec / 60);
  if (mins < 60) return `剩余 ${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `剩余 ${hrs} 小时 ${remMins} 分` : `剩余 ${hrs} 小时`;
}

export default function ContinueWatching({ className }: ContinueWatchingProps) {
  const router = useRouter();
  const [playRecords, setPlayRecords] = useState<DedupedPlayRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const updatePlayRecords = (allRecords: Record<string, PlayRecord>) => {
    const sorted = Object.entries(allRecords)
      .map(([key, record]) => ({
        ...record,
        key,
      }))
      .sort((a, b) => b.save_time - a.save_time);

    // 按片名智能合并不同片源产生的重复观看卡片，始终保留最新播放的一条
    const byTitle = new Map<string, DedupedPlayRecord>();
    for (const rec of sorted) {
      const normalized = he
        .decode(rec.title || '')
        .trim()
        .toLowerCase();
      const existing = byTitle.get(normalized);
      if (!existing) {
        byTitle.set(normalized, { ...rec, allKeys: [rec.key] });
      } else {
        existing.allKeys.push(rec.key);
      }
    }

    setPlayRecords(Array.from(byTitle.values()));
  };

  useEffect(() => {
    const fetchPlayRecords = async () => {
      try {
        setLoading(true);
        const allRecords = await getAllPlayRecords();
        updatePlayRecords(allRecords);
      } catch (error) {
        console.error('获取播放记录失败:', error);
        setPlayRecords([]);
      } finally {
        setLoading(false);
      }
    };

    fetchPlayRecords();

    const unsubscribe = subscribeToDataUpdates(
      'playRecordsUpdated',
      (newRecords: Record<string, PlayRecord>) => {
        updatePlayRecords(newRecords);
      }
    );

    return unsubscribe;
  }, []);

  if (!loading && playRecords.length === 0) {
    return null;
  }

  const getProgress = (record: PlayRecord) => {
    if (!record.total_time || record.total_time === 0) return 0;
    return Math.min(
      100,
      Math.max(2, (record.play_time / record.total_time) * 100)
    );
  };

  const parseKey = (key: string) => {
    const plusIndex = key.indexOf('+');
    return {
      source: key.slice(0, plusIndex),
      id: key.slice(plusIndex + 1),
    };
  };

  const handleOpen = (record: DedupedPlayRecord) => {
    const { source, id } = parseKey(record.key);
    const params = new URLSearchParams({
      source,
      id,
      title: record.title,
      ...(record.year ? { year: record.year } : {}),
      ...(record.search_title ? { stitle: record.search_title } : {}),
      ...(record.total_episodes > 1 ? { stype: 'tv' } : {}),
    });
    router.push(`/play?${params.toString()}`);
  };

  const handleDelete = async (
    e: React.MouseEvent,
    record: DedupedPlayRecord
  ) => {
    e.stopPropagation();
    // 同步移除该影片在不同片源下的旧历史记录，避免删完又弹出重复项
    await Promise.allSettled(
      record.allKeys.map((k) => {
        const { source, id } = parseKey(k);
        return deletePlayRecord(source, id);
      })
    );
    setPlayRecords((prev) => prev.filter((r) => r.key !== record.key));
  };

  return (
    <section className={`mb-10 ${className || ''}`}>
      {/* Apple TV+ / Infuse 风格分层宽屏继续观看卡：智能去重 + 剩余时长 + 永不裁脸 */}
      <ScrollableRow
        headerLeft={
          <div className='flex items-center gap-2.5'>
            <span className='w-1 h-5 rounded-full bg-[#E50914]' />
            <h2 className='text-lg sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white'>
              继续观看
            </h2>
          </div>
        }
        headerRight={
          !loading && playRecords.length > 0 ? (
            <button
              type='button'
              className='text-xs sm:text-sm text-gray-500 hover:text-[#E50914] dark:text-white/50 dark:hover:text-white transition-colors'
              onClick={async () => {
                await clearAllPlayRecords();
                setPlayRecords([]);
              }}
            >
              清空记录
            </button>
          ) : null
        }
      >
        {loading
          ? Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className='min-w-[270px] w-[270px] sm:min-w-[330px] sm:w-[330px] h-[132px] sm:h-[144px] flex-shrink-0 rounded-xl cinema-shimmer'
              />
            ))
          : playRecords.map((record) => {
              const progress = getProgress(record);
              const remainingLabel = formatRemaining(
                record.play_time,
                record.total_time
              );
              const posterUrl = processImageUrl(
                upgradeDoubanImageToHD(record.cover)
              );
              const titleText = he.decode(record.title || '');
              return (
                <div
                  key={record.key}
                  onClick={() => handleOpen(record)}
                  className='group relative min-w-[270px] w-[270px] sm:min-w-[330px] sm:w-[330px] h-[132px] sm:h-[144px] flex-shrink-0 rounded-xl overflow-hidden cursor-pointer bg-[#18181c] ring-1 ring-black/10 dark:ring-white/10 hover:ring-white/30 shadow-[0_12px_32px_rgba(0,0,0,0.45)] hover:shadow-[0_22px_48px_rgba(0,0,0,0.85)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1'
                >
                  {/* 柔和影院氛围底光 */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterUrl}
                    alt=''
                    aria-hidden='true'
                    loading='lazy'
                    referrerPolicy='no-referrer'
                    className='absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-40 saturate-150 transition-opacity duration-500 group-hover:opacity-55'
                  />
                  <div className='absolute inset-0 bg-gradient-to-r from-[#141417]/92 via-[#141417]/78 to-[#141417]/55' />
                  {/* 顶部极细玻璃高光边 */}
                  <div className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent' />

                  {/* 内容布局：左侧完整 2:3 高清小海报 + 右侧信息 */}
                  <div className='relative z-10 h-full p-3 sm:p-3.5 pb-4 flex items-center gap-3.5'>
                    <div className='relative w-[68px] sm:w-[76px] aspect-[2/3] flex-shrink-0 rounded-lg overflow-hidden shadow-[0_8px_20px_rgba(0,0,0,0.75)] ring-1 ring-white/20'>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={posterUrl}
                        alt={titleText}
                        loading='lazy'
                        referrerPolicy='no-referrer'
                        className='w-full h-full object-cover transition-transform duration-500 group-hover:scale-105'
                      />
                    </div>

                    <div className='flex-1 min-w-0 h-full flex flex-col justify-between py-0.5'>
                      <div className='pr-6'>
                        <p className='text-sm sm:text-[15px] font-bold text-white leading-snug line-clamp-2 drop-shadow-sm'>
                          {titleText}
                        </p>
                        <div className='flex items-center gap-2 mt-1.5 flex-wrap'>
                          {record.total_episodes > 1 ? (
                            <span className='px-1.5 py-0.5 rounded bg-white/12 text-white/90 text-[11px] font-semibold'>
                              第 {record.index} / {record.total_episodes} 集
                            </span>
                          ) : remainingLabel ? (
                            <span className='px-1.5 py-0.5 rounded bg-white/10 text-white/80 text-[11px] font-medium'>
                              {remainingLabel}
                            </span>
                          ) : (
                            <span className='px-1.5 py-0.5 rounded bg-white/10 text-white/75 text-[11px] font-medium'>
                              已看 {Math.round(progress)}%
                            </span>
                          )}
                          {record.source_name && (
                            <span className='text-[11px] text-white/45 truncate max-w-[90px]'>
                              {record.source_name}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className='flex items-center justify-between'>
                        <span className='text-[11px] font-medium text-white/50 group-hover:text-white/85 transition-colors truncate pr-2'>
                          {record.total_episodes > 1 && remainingLabel
                            ? remainingLabel
                            : '点击继续播放'}
                        </span>
                        <div className='w-8 h-8 rounded-full bg-white/90 group-hover:bg-[#E50914] text-black group-hover:text-white flex items-center justify-center shadow-lg flex-shrink-0 transition-all duration-300 group-hover:scale-110'>
                          <Play className='w-3.5 h-3.5 fill-current ml-0.5' />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 右上角移除按钮 */}
                  <button
                    type='button'
                    onClick={(e) => handleDelete(e, record)}
                    title='移除观看记录'
                    className='opacity-0 group-hover:opacity-100 absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full bg-black/60 hover:bg-[#E50914] text-white/80 hover:text-white flex items-center justify-center transition-all border border-white/15 backdrop-blur-md'
                  >
                    <Trash2 className='w-3.5 h-3.5' />
                  </button>

                  {/* 贴底网飞红播放进度条 */}
                  <div className='absolute inset-x-0 bottom-0 h-[3px] bg-white/15'>
                    <div
                      className='h-full bg-[#E50914] transition-all duration-500'
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              );
            })}
      </ScrollableRow>
    </section>
  );
}
