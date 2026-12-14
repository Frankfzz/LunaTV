import { ArrowLeft } from 'lucide-react';

export function BackButton() {
  return (
    <button
      type='button'
      onClick={() => window.history.back()}
      className='w-9 h-9 p-2 rounded-full flex items-center justify-center text-gray-700 hover:bg-black/5 dark:text-white/80 dark:hover:text-white dark:hover:bg-white/10 transition-colors'
      aria-label='返回'
    >
      <ArrowLeft className='w-full h-full' />
    </button>
  );
}
