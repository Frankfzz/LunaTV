import { Lock, ShieldAlert } from 'lucide-react';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: '安全配置提示 - LunaTV',
  description: '站点访问安全配置提示',
};

export default function WarningPage() {
  return (
    <div className='min-h-screen bg-[#f5f5f5] dark:bg-[#141414] flex items-center justify-center p-4'>
      <div className='max-w-xl w-full bg-white dark:bg-[#18181b] rounded-2xl shadow-2xl p-6 sm:p-8 border border-black/[0.08] dark:border-white/[0.09]'>
        <div className='flex justify-center mb-5'>
          <div className='w-16 h-16 bg-[#E50914]/12 border border-[#E50914]/25 rounded-full flex items-center justify-center'>
            <ShieldAlert
              className='w-8 h-8 text-[#E50914]'
              strokeWidth={1.75}
            />
          </div>
        </div>

        <div className='text-center mb-6'>
          <h1 className='text-2xl font-bold tracking-tight text-gray-900 dark:text-white mb-2'>
            安全访问配置提示
          </h1>
          <div className='w-10 h-1 bg-[#E50914] mx-auto rounded-full' />
        </div>

        <div className='space-y-5'>
          <div className='bg-[#E50914]/[0.07] border border-[#E50914]/25 p-4 rounded-xl'>
            <p className='text-sm font-semibold text-[#E50914] mb-1'>
              未检测到访问密码配置
            </p>
            <p className='text-sm text-gray-600 dark:text-white/70 leading-relaxed'>
              当前站点未启用访问控制，建议在公网部署时配置密码以保护您的私人影院与云端资源。
            </p>
          </div>

          <div className='space-y-2.5'>
            <h2 className='text-xs font-semibold tracking-wider uppercase text-gray-400 dark:text-white/45'>
              潜在风险说明
            </h2>
            <ul className='space-y-2 text-sm text-gray-600 dark:text-white/70'>
              <li className='flex items-start gap-2.5'>
                <span className='w-1.5 h-1.5 rounded-full bg-[#E50914] mt-2 flex-shrink-0' />
                <span>
                  未经授权的访问可能消耗您的 Redis 与 Serverless 免费额度
                </span>
              </li>
              <li className='flex items-start gap-2.5'>
                <span className='w-1.5 h-1.5 rounded-full bg-[#E50914] mt-2 flex-shrink-0' />
                <span>
                  公开暴露站点配置可能导致个人片单与观影记录被他人改动
                </span>
              </li>
            </ul>
          </div>

          <div className='bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] rounded-xl p-4'>
            <h3 className='text-sm font-semibold text-gray-900 dark:text-white mb-1.5 flex items-center gap-2'>
              <Lock className='w-4 h-4 text-[#E50914]' />
              安全配置建议
            </h3>
            <p className='text-sm text-gray-600 dark:text-white/70'>
              请在部署环境变量中配置{' '}
              <code className='bg-black/[0.06] dark:bg-white/10 px-1.5 py-0.5 rounded text-xs font-mono text-gray-900 dark:text-white'>
                PASSWORD
              </code>{' '}
              以立即启用登录访问控制。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
