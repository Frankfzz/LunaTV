import { Suspense } from 'react';

import MobileBottomNav from './MobileBottomNav';
import MobileHeader from './MobileHeader';
import TopNav from './TopNav';

interface PageLayoutProps {
  children: React.ReactNode;
  activePath?: string;
}

const PageLayout = ({ children, activePath = '/' }: PageLayoutProps) => {
  const isHome = activePath === '/';

  return (
    <div className='w-full min-h-screen bg-[#f5f5f5] dark:bg-[#141414]'>
      {/* 移动端头部 */}
      <MobileHeader showBackButton={['/play', '/live'].includes(activePath)} />

      {/* 桌面端网飞风格顶部导航栏 */}
      <Suspense fallback={null}>
        <TopNav activePath={activePath} />
      </Suspense>

      {/* 主内容区域 */}
      <main
        className={`w-full min-h-screen mb-14 md:mb-0 mt-12 ${
          isHome ? 'md:mt-0' : 'md:mt-16'
        }`}
        style={{
          paddingBottom: 'calc(3.5rem + env(safe-area-inset-bottom))',
        }}
      >
        {children}
      </main>

      {/* 移动端底部导航 */}
      <div className='md:hidden'>
        <MobileBottomNav activePath={activePath} />
      </div>
    </div>
  );
};

export default PageLayout;
