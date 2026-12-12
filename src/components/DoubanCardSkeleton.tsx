import { ImagePlaceholder } from '@/components/ImagePlaceholder';

const DoubanCardSkeleton = () => {
  return (
    <div className='w-full'>
      <div className='group relative w-full rounded-lg bg-transparent shadow-none flex flex-col'>
        {/* 图片占位符 - 流光骨架屏 */}
        <ImagePlaceholder aspectRatio='aspect-[2/3]' />

        {/* 信息层骨架 */}
        <div className='mt-2.5 px-0.5'>
          <div className='h-3.5 w-3/4 rounded cinema-shimmer' />
        </div>
      </div>
    </div>
  );
};

export default DoubanCardSkeleton;
