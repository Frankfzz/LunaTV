import { Suspense } from 'react';

import MobileBottomNav from './MobileBottomNav';
import MobileHeader from './MobileHeader';
import QuickViewModal from './QuickViewModal';
import SpotlightSearch from './SpotlightSearch';
import TopNav from './TopNav';

interface PageLayoutProps {
  children: React.ReactNode;
  activePath?: string;
}

const PageLayout = ({ children, activePath = '/' }: PageLayoutProps) => {
  const isHome = activePath === '/';

  return (
    <div className='w-full min-h-screen bg-[#f5f5f5] dark:bg-[#141414]'>
      {/* 移动端头部（首页透明滚顶渐变，其余页毛玻璃吸顶） */}
      <Suspense fallback={null}>
        <MobileHeader
          showBackButton={['/play', '/live'].includes(activePath)}
        />
      </Suspense>

      {/* 桌面端网飞风格顶部导航栏 */}
      <Suspense fallback={null}>
        <TopNav activePath={activePath} />
      </Suspense>

      {/* 主内容区域 */}
      <main
        className={`w-full min-h-screen mb-14 md:mb-0 ${
          isHome ? 'mt-0' : 'mt-12 md:mt-16'
        }`}
        style={{
          paddingBottom: 'calc(3.5rem + env(safe-area-inset-bottom))',
        }}
      >
        {children}
      </main>

      {/* 移动端底部导航 */}
      <div className='md:hidden'>
        <Suspense fallback={null}>
          <MobileBottomNav activePath={activePath} />
        </Suspense>
      </div>

      {/* 全局 Spotlight 极速搜索 & 影片详情预览浮层 */}
      <SpotlightSearch />
      <QuickViewModal />
    </div>
  );
};

export default PageLayout;
