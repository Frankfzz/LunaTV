// 图片占位符组件 - 使用旗舰影院流光骨架屏（支持亮暗模式）
const ImagePlaceholder = ({ aspectRatio }: { aspectRatio: string }) => (
  <div className={`w-full ${aspectRatio} rounded-lg cinema-shimmer`} />
);

export { ImagePlaceholder };
