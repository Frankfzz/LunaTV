/* eslint-disable @typescript-eslint/no-explicit-any */

'use client';

import { AlertCircle, CheckCircle, Lock, User } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';

import {
  getDoubanCategories,
  upgradeDoubanImageToHD,
} from '@/lib/douban.client';
import { processImageUrl } from '@/lib/utils';
import { CURRENT_VERSION } from '@/lib/version';
import { checkForUpdates, UpdateStatus } from '@/lib/version_check';

import { useSite } from '@/components/SiteProvider';
import { ThemeToggle } from '@/components/ThemeToggle';

// 版本显示组件
function VersionDisplay() {
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const checkUpdate = async () => {
      try {
        const status = await checkForUpdates();
        setUpdateStatus(status);
      } catch (_) {
        // do nothing
      } finally {
        setIsChecking(false);
      }
    };

    checkUpdate();
  }, []);

  return (
    <button
      type='button'
      onClick={() =>
        window.open('https://github.com/MoonTechLab/LunaTV', '_blank')
      }
      className='absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 text-xs text-white/45 hover:text-white/80 transition-colors cursor-pointer'
    >
      <span className='font-mono'>v{CURRENT_VERSION}</span>
      {!isChecking && updateStatus !== UpdateStatus.FETCH_FAILED && (
        <div
          className={`flex items-center gap-1.5 ${
            updateStatus === UpdateStatus.HAS_UPDATE
              ? 'text-amber-400'
              : updateStatus === UpdateStatus.NO_UPDATE
              ? 'text-emerald-400'
              : ''
          }`}
        >
          {updateStatus === UpdateStatus.HAS_UPDATE && (
            <>
              <AlertCircle className='w-3.5 h-3.5' />
              <span className='font-medium text-xs'>有新版本</span>
            </>
          )}
          {updateStatus === UpdateStatus.NO_UPDATE && (
            <>
              <CheckCircle className='w-3.5 h-3.5' />
              <span className='font-medium text-xs'>已是最新</span>
            </>
          )}
        </div>
      )}
    </button>
  );
}

// 登录页背景：3D 透视倾斜无限滚动影院海报矩阵墙
function LoginPosterWall3D() {
  const [posters, setPosters] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      getDoubanCategories({
        kind: 'movie',
        category: '热门',
        type: '全部',
        pageLimit: 20,
      }),
      getDoubanCategories({
        kind: 'movie',
        category: '豆瓣高分',
        type: '全部',
        pageLimit: 15,
      }),
    ]).then(([hotRes, topRes]) => {
      if (cancelled) return;
      const urls: string[] = [];
      const seen = new Set<string>();
      const pushList = (list?: Array<{ poster?: string }>) => {
        if (!list) return;
        list.forEach((item) => {
          if (item.poster && !seen.has(item.poster)) {
            seen.add(item.poster);
            urls.push(processImageUrl(upgradeDoubanImageToHD(item.poster)));
          }
        });
      };
      if (hotRes.status === 'fulfilled') pushList(hotRes.value.list);
      if (topRes.status === 'fulfilled') pushList(topRes.value.list);
      if (urls.length > 0) setPosters(urls.slice(0, 30));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 分成 5 列 3D 纵移海报矩阵（每列复制一份实现无缝首尾循环）
  const columns = useMemo(() => {
    const colCount = 5;
    const cols: string[][] = Array.from({ length: colCount }, () => []);
    if (posters.length > 0) {
      posters.forEach((url, idx) => {
        cols[idx % colCount].push(url);
      });
    } else {
      // 未拉到海报时的暗黑影院占位胶片格
      for (let c = 0; c < colCount; c++) {
        for (let r = 0; r < 6; r++) {
          cols[c].push('');
        }
      }
    }
    return cols;
  }, [posters]);

  return (
    <div
      aria-hidden='true'
      className='pointer-events-none absolute inset-0 overflow-hidden select-none'
      style={{ perspective: '1100px' }}
    >
      {/* 3D 倾斜透视海报矩阵 */}
      <div
        className='absolute -inset-24 grid grid-cols-3 sm:grid-cols-5 gap-4 sm:gap-5 opacity-45'
        style={{
          transform: 'rotateX(22deg) rotateZ(-11deg) scale(1.26)',
          transformStyle: 'preserve-3d',
        }}
      >
        {columns.map((col, colIdx) => {
          const isEven = colIdx % 2 === 0;
          const looped = [...col, ...col];
          return (
            <div
              key={colIdx}
              className={`flex flex-col gap-4 sm:gap-5 ${
                colIdx >= 3 ? 'hidden sm:flex' : 'flex'
              } ${
                isEven ? 'animate-cinema-wall-up' : 'animate-cinema-wall-down'
              }`}
            >
              {looped.map((src, rowIdx) => (
                <div
                  key={`${colIdx}-${rowIdx}`}
                  className='relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#1a1a1e] ring-1 ring-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.8)]'
                >
                  {src ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={src}
                      alt=''
                      loading='lazy'
                      referrerPolicy='no-referrer'
                      className='w-full h-full object-cover saturate-[0.85]'
                    />
                  ) : (
                    <div className='w-full h-full cinema-shimmer opacity-30' />
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* 电影院景深暗角与中心聚光护眼遮罩 */}
      <div
        className='absolute inset-0'
        style={{
          background:
            'radial-gradient(ellipse 68% 64% at 50% 48%, rgba(16,16,19,0.52) 0%, rgba(12,12,14,0.88) 62%, rgba(10,10,12,0.98) 100%)',
        }}
      />
      <div className='absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[380px] rounded-full bg-[#E50914]/18 blur-[140px]' />
      <div className='absolute inset-0 cinema-grain' />
    </div>
  );
}

// 仅允许跳回站内地址，避免 ?redirect= 被用作开放重定向
function sanitizeRedirect(target: string | null): string {
  if (!target) return '/';
  if (
    !target.startsWith('/') ||
    target.startsWith('//') ||
    target.startsWith('/\\')
  ) {
    return '/';
  }
  return target;
}

function LoginPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [shouldAskUsername, setShouldAskUsername] = useState(false);

  const { siteName } = useSite();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const storageType = (window as any).RUNTIME_CONFIG?.STORAGE_TYPE;
      setShouldAskUsername(storageType && storageType !== 'localstorage');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!password || (shouldAskUsername && !username)) return;

    try {
      setLoading(true);
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password,
          ...(shouldAskUsername ? { username } : {}),
        }),
      });

      if (res.ok) {
        router.replace(sanitizeRedirect(searchParams.get('redirect')));
      } else {
        const data = await res.json().catch(() => ({}));
        setError(
          data.error ?? (res.status === 401 ? '密码错误' : '服务器错误')
        );
      }
    } catch {
      setError('网络错误，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='relative min-h-screen flex items-center justify-center px-4 overflow-hidden bg-[#0e0e11]'>
      {/* 3D 倾斜流动影院海报矩阵背景墙 */}
      <LoginPosterWall3D />

      <div className='absolute top-4 right-4 z-20'>
        <ThemeToggle />
      </div>

      {/* VisionOS 风格空间悬浮磨砂登录卡 */}
      <div className='relative z-10 w-full max-w-[420px] rounded-2xl bg-[#161619]/82 backdrop-blur-2xl shadow-[0_36px_110px_rgba(0,0,0,0.92)] p-8 sm:p-10 border border-white/[0.11] animate-cinema-fade overflow-hidden'>
        {/* 顶部极细镜面高光线 */}
        <div className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent' />

        <div className='text-center mb-8 space-y-2'>
          <h1 className='text-[#E50914] tracking-[0.12em] uppercase text-4xl font-black drop-shadow-[0_4px_24px_rgba(229,9,20,0.4)]'>
            {siteName}
          </h1>
          <p className='text-[11px] font-semibold tracking-[0.26em] uppercase text-white/45'>
            PRIVATE CINEMA
          </p>
        </div>

        <form onSubmit={handleSubmit} className='space-y-4'>
          {shouldAskUsername && (
            <div className='relative'>
              <label htmlFor='username' className='sr-only'>
                用户名
              </label>
              <User className='w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none' />
              <input
                id='username'
                type='text'
                autoComplete='username'
                className='block w-full rounded-xl bg-[#222226]/90 border border-white/[0.09] py-3.5 pl-10 pr-4 text-white placeholder:text-white/35 focus:border-[#E50914]/80 focus:ring-2 focus:ring-[#E50914]/25 focus:outline-none text-sm sm:text-base transition-all'
                placeholder='输入用户名'
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
          )}

          <div className='relative'>
            <label htmlFor='password' className='sr-only'>
              密码
            </label>
            <Lock className='w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none' />
            <input
              id='password'
              type='password'
              autoComplete='current-password'
              className='block w-full rounded-xl bg-[#222226]/90 border border-white/[0.09] py-3.5 pl-10 pr-4 text-white placeholder:text-white/35 focus:border-[#E50914]/80 focus:ring-2 focus:ring-[#E50914]/25 focus:outline-none text-sm sm:text-base transition-all'
              placeholder='输入访问密码'
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p className='text-xs sm:text-sm text-amber-400 font-medium pt-0.5'>
              {error}
            </p>
          )}

          <button
            type='submit'
            disabled={!password || loading || (shouldAskUsername && !username)}
            className='mt-2 inline-flex w-full justify-center rounded-xl bg-[#E50914] hover:bg-[#f6121d] active:scale-[0.985] py-3.5 text-sm sm:text-base font-bold text-white shadow-[0_12px_32px_rgba(229,9,20,0.4)] transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-45'
          >
            {loading ? '正在进入影厅...' : '进入影院'}
          </button>
        </form>
      </div>

      {/* 版本信息显示 */}
      <VersionDisplay />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className='min-h-screen bg-[#0e0e11]' />}>
      <LoginPageClient />
    </Suspense>
  );
}
