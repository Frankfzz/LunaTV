/* eslint-disable no-console,react-hooks/exhaustive-deps */

'use client';

import {
  Bug,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { changelog, ChangelogEntry } from '@/lib/changelog';
import { CURRENT_VERSION } from '@/lib/version';
import { compareVersions, UpdateStatus } from '@/lib/version_check';

interface VersionPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

interface RemoteChangelogEntry {
  version: string;
  date: string;
  added: string[];
  changed: string[];
  fixed: string[];
}

export const VersionPanel: React.FC<VersionPanelProps> = ({
  isOpen,
  onClose,
}) => {
  const [mounted, setMounted] = useState(false);
  const [remoteChangelog, setRemoteChangelog] = useState<ChangelogEntry[]>([]);
  const [hasUpdate, setIsHasUpdate] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string>('');
  const [showRemoteContent, setShowRemoteContent] = useState(false);

  // 确保组件已挂载
  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Body 滚动锁定 - 使用 overflow 方式避免布局问题
  useEffect(() => {
    if (isOpen) {
      const body = document.body;
      const html = document.documentElement;

      // 保存原始样式
      const originalBodyOverflow = body.style.overflow;
      const originalHtmlOverflow = html.style.overflow;

      // 只设置 overflow 来阻止滚动
      body.style.overflow = 'hidden';
      html.style.overflow = 'hidden';

      return () => {
        // 恢复所有原始样式
        body.style.overflow = originalBodyOverflow;
        html.style.overflow = originalHtmlOverflow;
      };
    }
  }, [isOpen]);

  // 获取远程变更日志
  useEffect(() => {
    if (isOpen) {
      fetchRemoteChangelog();
    }
  }, [isOpen]);

  // 获取远程变更日志
  const fetchRemoteChangelog = async () => {
    try {
      const response = await fetch(
        'https://raw.githubusercontent.com/MoonTechLab/LunaTV/main/CHANGELOG'
      );
      if (response.ok) {
        const content = await response.text();
        const parsed = parseChangelog(content);
        setRemoteChangelog(parsed);

        // 检查是否有更新
        if (parsed.length > 0) {
          const latest = parsed[0];
          setLatestVersion(latest.version);
          setIsHasUpdate(
            compareVersions(latest.version) === UpdateStatus.HAS_UPDATE
          );
        }
      } else {
        console.error(
          '获取远程变更日志失败:',
          response.status,
          response.statusText
        );
      }
    } catch (error) {
      console.error('获取远程变更日志失败:', error);
    }
  };

  // 解析变更日志格式
  const parseChangelog = (content: string): RemoteChangelogEntry[] => {
    const lines = content.split('\n');
    const versions: RemoteChangelogEntry[] = [];
    let currentVersion: RemoteChangelogEntry | null = null;
    let currentSection: string | null = null;
    let inVersionContent = false;

    for (const line of lines) {
      const trimmedLine = line.trim();

      // 匹配版本行: ## [X.Y.Z] - YYYY-MM-DD
      const versionMatch = trimmedLine.match(
        /^## \[([\d.]+)\] - (\d{4}-\d{2}-\d{2})$/
      );
      if (versionMatch) {
        if (currentVersion) {
          versions.push(currentVersion);
        }

        currentVersion = {
          version: versionMatch[1],
          date: versionMatch[2],
          added: [],
          changed: [],
          fixed: [],
        };
        currentSection = null;
        inVersionContent = true;
        continue;
      }

      // 如果遇到下一个版本或到达文件末尾，停止处理当前版本
      if (inVersionContent && currentVersion) {
        // 匹配章节标题
        if (trimmedLine === '### Added') {
          currentSection = 'added';
          continue;
        } else if (trimmedLine === '### Changed') {
          currentSection = 'changed';
          continue;
        } else if (trimmedLine === '### Fixed') {
          currentSection = 'fixed';
          continue;
        }

        // 匹配条目: - 内容
        if (trimmedLine.startsWith('- ') && currentSection) {
          const entry = trimmedLine.substring(2);
          if (currentSection === 'added') {
            currentVersion.added.push(entry);
          } else if (currentSection === 'changed') {
            currentVersion.changed.push(entry);
          } else if (currentSection === 'fixed') {
            currentVersion.fixed.push(entry);
          }
        }
      }
    }

    // 添加最后一个版本
    if (currentVersion) {
      versions.push(currentVersion);
    }

    return versions;
  };

  // 渲染变更日志条目
  const renderChangelogEntry = (
    entry: ChangelogEntry | RemoteChangelogEntry,
    isCurrentVersion = false,
    isRemote = false
  ) => {
    const isUpdate = isRemote && hasUpdate && entry.version === latestVersion;

    return (
      <div
        key={entry.version}
        className={`p-4 rounded-xl border ${
          isCurrentVersion
            ? 'bg-black/[0.03] dark:bg-white/[0.05] border-[#E50914]/40'
            : isUpdate
            ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-300/60 dark:border-amber-400/25'
            : 'bg-black/[0.02] dark:bg-white/[0.03] border-black/[0.06] dark:border-white/[0.07]'
        }`}
      >
        {/* 版本标题 */}
        <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <h4 className='text-base font-bold text-gray-900 dark:text-white'>
              v{entry.version}
            </h4>
            {isCurrentVersion && (
              <span className='px-2 py-0.5 text-[11px] font-semibold bg-[#E50914]/15 text-[#E50914] border border-[#E50914]/25 rounded-full'>
                当前版本
              </span>
            )}
            {isUpdate && (
              <span className='px-2 py-0.5 text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/25 rounded-full flex items-center gap-1'>
                <Download className='w-3 h-3' />
                可更新
              </span>
            )}
          </div>
          <div className='flex items-center gap-2 text-xs text-gray-500 dark:text-white/45'>
            {entry.date}
          </div>
        </div>

        {/* 变更内容 */}
        <div className='space-y-3'>
          {entry.added.length > 0 && (
            <div>
              <h5 className='text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1.5 flex items-center gap-1'>
                <Plus className='w-3.5 h-3.5' />
                新增功能
              </h5>
              <ul className='space-y-1'>
                {entry.added.map((item, index) => (
                  <li
                    key={index}
                    className='text-xs sm:text-sm text-gray-700 dark:text-white/75 flex items-start gap-2'
                  >
                    <span className='w-1.5 h-1.5 bg-emerald-500 rounded-full mt-2 flex-shrink-0' />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {entry.changed.length > 0 && (
            <div>
              <h5 className='text-xs font-semibold text-sky-600 dark:text-sky-400 mb-1.5 flex items-center gap-1'>
                <RefreshCw className='w-3.5 h-3.5' />
                功能改进
              </h5>
              <ul className='space-y-1'>
                {entry.changed.map((item, index) => (
                  <li
                    key={index}
                    className='text-xs sm:text-sm text-gray-700 dark:text-white/75 flex items-start gap-2'
                  >
                    <span className='w-1.5 h-1.5 bg-sky-500 rounded-full mt-2 flex-shrink-0' />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {entry.fixed.length > 0 && (
            <div>
              <h5 className='text-xs font-semibold text-purple-600 dark:text-purple-400 mb-1.5 flex items-center gap-1'>
                <Bug className='w-3.5 h-3.5' />
                问题修复
              </h5>
              <ul className='space-y-1'>
                {entry.fixed.map((item, index) => (
                  <li
                    key={index}
                    className='text-xs sm:text-sm text-gray-700 dark:text-white/75 flex items-start gap-2'
                  >
                    <span className='w-1.5 h-1.5 bg-purple-500 rounded-full mt-2 flex-shrink-0' />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  };

  // 版本面板内容
  const versionPanelContent = (
    <>
      {/* 背景遮罩 */}
      <div
        className='fixed inset-0 bg-black/70 backdrop-blur-md z-[1000]'
        onClick={onClose}
        onTouchMove={(e) => {
          e.preventDefault();
        }}
        onWheel={(e) => {
          e.preventDefault();
        }}
        style={{
          touchAction: 'none',
        }}
      />

      {/* 版本面板 */}
      <div
        className='fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-xl max-h-[88vh] bg-white dark:bg-[#18181b] border border-black/[0.08] dark:border-white/[0.09] rounded-2xl shadow-2xl z-[1001] overflow-hidden'
        onTouchMove={(e) => {
          e.stopPropagation();
        }}
        style={{
          touchAction: 'auto',
        }}
      >
        {/* 标题栏 */}
        <div className='flex items-center justify-between px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.07]'>
          <div className='flex items-center gap-2.5'>
            <span className='w-1 h-5 rounded-full bg-[#E50914]' />
            <h3 className='text-base sm:text-lg font-bold text-gray-900 dark:text-white'>
              版本信息
            </h3>
            <div className='flex flex-wrap items-center gap-1.5'>
              <span className='px-2.5 py-0.5 text-xs font-mono font-semibold bg-black/[0.05] dark:bg-white/[0.08] text-gray-700 dark:text-white/85 rounded-full'>
                v{CURRENT_VERSION}
              </span>
              {hasUpdate && (
                <span className='px-2.5 py-0.5 text-xs font-medium bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/25 rounded-full flex items-center gap-1'>
                  <Download className='w-3 h-3' />
                  <span>可更新</span>
                </span>
              )}
            </div>
          </div>
          <button
            type='button'
            onClick={onClose}
            className='w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-black/5 dark:text-white/50 dark:hover:text-white dark:hover:bg-white/10 transition-colors'
            aria-label='关闭'
          >
            <X className='w-4 h-4' />
          </button>
        </div>

        {/* 内容区域 */}
        <div className='p-5 overflow-y-auto max-h-[calc(88vh-72px)]'>
          <div className='space-y-5'>
            {/* 远程更新信息 */}
            {hasUpdate && (
              <div className='bg-amber-500/10 border border-amber-400/25 rounded-xl p-4'>
                <div className='flex flex-col gap-3'>
                  <div className='flex items-center gap-3'>
                    <div className='w-9 h-9 bg-amber-500/15 rounded-full flex items-center justify-center flex-shrink-0'>
                      <Download className='w-4 h-4 text-amber-500 dark:text-amber-300' />
                    </div>
                    <div className='min-w-0 flex-1'>
                      <h4 className='text-sm font-semibold text-gray-900 dark:text-white'>
                        发现新版本
                      </h4>
                      <p className='text-xs text-gray-600 dark:text-white/60 break-all'>
                        v{CURRENT_VERSION} → v{latestVersion}
                      </p>
                    </div>
                  </div>
                  <a
                    href='https://github.com/MoonTechLab/LunaTV'
                    target='_blank'
                    rel='noopener noreferrer'
                    className='inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#E50914] hover:bg-[#f6121d] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors w-full'
                  >
                    <Download className='w-4 h-4' />
                    前往仓库
                  </a>
                </div>
              </div>
            )}

            {/* 当前为最新版本信息 */}
            {!hasUpdate && (
              <div className='bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] rounded-xl p-4'>
                <div className='flex flex-col gap-3'>
                  <div className='flex items-center gap-3'>
                    <div className='w-9 h-9 bg-emerald-500/15 rounded-full flex items-center justify-center flex-shrink-0'>
                      <CheckCircle className='w-4 h-4 text-emerald-500 dark:text-emerald-400' />
                    </div>
                    <div className='min-w-0 flex-1'>
                      <h4 className='text-sm font-semibold text-gray-900 dark:text-white'>
                        当前为最新版本
                      </h4>
                      <p className='text-xs text-gray-500 dark:text-white/55 break-all'>
                        已是最新版本 v{CURRENT_VERSION}
                      </p>
                    </div>
                  </div>
                  <a
                    href='https://github.com/MoonTechLab/LunaTV'
                    target='_blank'
                    rel='noopener noreferrer'
                    className='inline-flex items-center justify-center gap-2 px-3 py-2 bg-black/[0.06] hover:bg-black/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-gray-800 dark:text-white text-xs sm:text-sm font-medium rounded-lg transition-colors w-full'
                  >
                    <CheckCircle className='w-4 h-4 text-emerald-500' />
                    查看项目仓库
                  </a>
                </div>
              </div>
            )}

            {/* 远程可更新内容 */}
            {hasUpdate && (
              <div className='space-y-3'>
                <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2'>
                  <h4 className='text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-2'>
                    <Download className='w-4 h-4 text-amber-400' />
                    远程更新内容
                  </h4>
                  <button
                    type='button'
                    onClick={() => setShowRemoteContent(!showRemoteContent)}
                    className='inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-gray-700 dark:text-white/80 rounded-lg transition-colors text-xs font-medium w-full sm:w-auto'
                  >
                    {showRemoteContent ? (
                      <>
                        <ChevronUp className='w-3.5 h-3.5' />
                        收起
                      </>
                    ) : (
                      <>
                        <ChevronDown className='w-3.5 h-3.5' />
                        查看更新内容
                      </>
                    )}
                  </button>
                </div>

                {showRemoteContent && remoteChangelog.length > 0 && (
                  <div className='space-y-3'>
                    {remoteChangelog
                      .filter((entry) => {
                        const localVersions = changelog.map(
                          (local) => local.version
                        );
                        return !localVersions.includes(entry.version);
                      })
                      .map((entry) => renderChangelogEntry(entry, false, true))}
                  </div>
                )}
              </div>
            )}

            {/* 变更日志标题 */}
            <div className='pt-1'>
              <h4 className='text-xs font-semibold tracking-wider uppercase text-gray-400 dark:text-white/40 pb-3'>
                变更日志
              </h4>

              <div className='space-y-3'>
                {changelog.map((entry) =>
                  renderChangelogEntry(
                    entry,
                    entry.version === CURRENT_VERSION,
                    false
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );

  // 使用 Portal 渲染到 document.body
  if (!mounted || !isOpen) return null;

  return createPortal(versionPanelContent, document.body);
};
