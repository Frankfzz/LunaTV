/* eslint-disable no-console */
'use client';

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
import { processImageUrl } from '@/lib/utils';

import ScrollableRow from '@/components/ScrollableRow';

interface ContinueWatchingProps {
  className?: string;
}

export default function ContinueWatching({ className }: ContinueWatchingProps) {
  const router = useRouter();
  const [playRecords, setPlayRecords] = useState<
    (PlayRecord & { key: string })[]
  >([]);
  const [loading, setLoading] = useState(true);

  const updatePlayRecords = (allRecords: Record<string, PlayRecord>) => {
    const recordsArray = Object.entries(allRecords).map(([key, record]) => ({
      ...record,
      key,
    }));
    const sortedRecords = recordsArray.sort(
      (a, b) => b.save_time - a.save_time
    );
    setPlayRecords(sortedRecords);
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
    return Math.min(100, Math.max(2, (record.play_time / record.total_time) * 100));
  };

  const parseKey = (key: string) => {
    const plusIndex = key.indexOf('+');
    return {
      source: key.slice(0, plusIndex),
      id: key.slice(plusIndex + 1),
    };
  };

  const handleOpen = (record: PlayRecord & { key: string }) => {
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
    record: PlayRecord & { key: string }
  ) => {
    e.stopPropagation();
    const { source, id } = parseKey(record.key);
    await deletePlayRecord(source, id);
    setPlayRecords((prev) => prev.filter((r) => r.key !== record.key));
  };

  return (
    <section className={`mb-10 ${className || ''}`}>
      {/* 16:9 宽屏电影剧照卡片行，与下方 2:3 竖版大海报形成宽窄节奏 */}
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
              className='text-xs sm:text-sm text-gray-500 hover:text-[#E50914] dark:text-[#a3a3a3] dark:hover:text-white transition-colors'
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
          ? Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className='min-w-[220px] w-[220px] sm:min-w-[290px] sm:w-[290px] flex-shrink-0'
              >
                <div className='aspect-video w-full rounded-lg cinema-shimmer' />
              </div>
            ))
          : playRecords.map((record) => {
              const progress = getProgress(record);
              const posterUrl = processImageUrl(record.cover);
              return (
                <div
                  key={record.key}
                  onClick={() => handleOpen(record)}
                  className='group relative min-w-[220px] w-[220px] sm:min-w-[295px] sm:w-[295px] aspect-video flex-shrink-0 rounded-lg overflow-hidden cursor-pointer bg-[#1a1a1a] shadow-[0_10px_28px_rgba(0,0,0,0.45)] ring-1 ring-black/10 dark:ring-white/10 hover:ring-white/35 transition-all duration-300 ease-out hover:scale-[1.04] hover:z-20'
                >
                  {/* 宽屏剧照层（自动取上部 25% 黄金人像区） */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterUrl}
                    alt={record.title}
                    loading='lazy'
                    referrerPolicy='no-referrer'
                    className='w-full h-full object-cover object-[center_22%] transition-transform duration-500 group-hover:scale-105'
                  />

                  {/* 底部影院暗角渐变 */}
                  <div className='absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-black/15' />

                  {/* 右上角：集数微标 + 悬停删除 */}
                  <div className='absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10'>
                    {record.total_episodes > 1 && (
                      <span className='px-2 py-0.5 rounded bg-black/75 backdrop-blur-md text-white/95 text-[11px] font-semibold border border-white/15'>
                        第 {record.index} 集 / {record.total_episodes}
                      </span>
                    )}
                    <button
                      onClick={(e) => handleDelete(e, record)}
                      title='移除观看记录'
                      className='opacity-0 group-hover:opacity-100 w-7 h-7 rounded-full bg-black/75 hover:bg-[#E50914] text-white/85 hover:text-white flex items-center justify-center transition-all border border-white/15'
                    >
                      <Trash2 className='w-3.5 h-3.5' />
                    </button>
                  </div>

                  {/* 中央：悬停白底播放键 */}
                  <div className='absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300'>
                    <div className='w-12 h-12 rounded-full bg-white/95 text-black flex items-center justify-center shadow-2xl scale-90 group-hover:scale-100 transition-transform'>
                      <Play className='w-5 h-5 fill-black ml-0.5' />
                    </div>
                  </div>

                  {/* 左下角：片名与来源 */}
                  <div className='absolute bottom-3 left-3 right-3 z-10'>
                    <p className='text-sm sm:text-[15px] font-bold text-white truncate drop-shadow'>
                      {record.title}
                    </p>
                    {record.source_name && (
                      <p className='text-[11px] text-white/65 truncate mt-0.5'>
                        {record.source_name}
                      </p>
                    )}
                  </div>

                  {/* 贴底网飞红播放进度条 */}
                  <div className='absolute inset-x-0 bottom-0 h-[3px] bg-white/25'>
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
