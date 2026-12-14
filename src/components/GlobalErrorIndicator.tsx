'use client';

import { AlertCircle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ErrorInfo {
  id: string;
  message: string;
  timestamp: number;
}

export function GlobalErrorIndicator() {
  const [currentError, setCurrentError] = useState<ErrorInfo | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleError = (event: CustomEvent) => {
      const { message } = event.detail;
      const newError: ErrorInfo = {
        id: Date.now().toString(),
        message,
        timestamp: Date.now(),
      };

      if (currentError) {
        setCurrentError(newError);
        setIsReplacing(true);
        setTimeout(() => {
          setIsReplacing(false);
        }, 200);
      } else {
        setCurrentError(newError);
      }

      setIsVisible(true);

      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = setTimeout(() => {
        setIsVisible(false);
        setCurrentError(null);
      }, 5000);
    };

    window.addEventListener('globalError', handleError as EventListener);

    return () => {
      window.removeEventListener('globalError', handleError as EventListener);
      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
    };
  }, [currentError]);

  const handleClose = () => {
    if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
    setIsVisible(false);
    setCurrentError(null);
    setIsReplacing(false);
  };

  if (!isVisible || !currentError) {
    return null;
  }

  return (
    <div className='fixed top-20 right-4 sm:right-6 z-[2000]'>
      <div
        className={`bg-[#18181b]/95 backdrop-blur-2xl text-white px-4 py-3 rounded-xl shadow-[0_16px_48px_rgba(0,0,0,0.75)] border border-[#E50914]/35 flex items-center gap-3 min-w-[260px] max-w-[380px] transition-all duration-300 ${
          isReplacing ? 'scale-[1.02]' : 'scale-100'
        } animate-cinema-fade`}
      >
        <AlertCircle className='w-4 h-4 text-[#E50914] flex-shrink-0' />
        <span className='text-xs sm:text-sm font-medium text-white/90 flex-1'>
          {currentError.message}
        </span>
        <button
          type='button'
          onClick={handleClose}
          className='w-6 h-6 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0'
          aria-label='关闭提示'
        >
          <X className='w-3.5 h-3.5' />
        </button>
      </div>
    </div>
  );
}

export function triggerGlobalError(message: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('globalError', {
        detail: { message },
      })
    );
  }
}
