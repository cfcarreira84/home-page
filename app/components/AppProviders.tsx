'use client';

import { ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { LanguageProvider } from '../context/LanguageContext';

export default function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LanguageProvider>{children}</LanguageProvider>
    </MotionConfig>
  );
}
