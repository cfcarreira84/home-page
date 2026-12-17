'use client';

import { useRef, CSSProperties } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import Image from 'next/image';

interface FloatingShapeProps {
  src: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  baseDuration?: number;
  reverse?: boolean;
  sizes?: string;
}

export default function FloatingShape({
  src,
  alt = '',
  className = '',
  style,
  baseDuration = 24,
  reverse = false,
  sizes = '(max-width: 768px) 320px, 600px',
}: FloatingShapeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { margin: '120px 0px' });
  const shouldReduceMotion = useReducedMotion();

  const durX = `${baseDuration}s`;
  const durY = `${(baseDuration * 1.45).toFixed(2)}s`;
  const durRot = `${(baseDuration * 1.83).toFixed(2)}s`;
  const isRunning = isInView && !shouldReduceMotion;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-reverse={reverse ? 'true' : 'false'}
      className={`labs-floating-shape pointer-events-none ${className}`}
      style={{
        ...style,
        ['--float-dur-x' as string]: durX,
        ['--float-dur-y' as string]: durY,
        ['--float-dur-rot' as string]: durRot,
        animationPlayState: isRunning ? 'running' : 'paused',
        willChange: isRunning ? 'transform' : 'auto',
      }}
    >
      <Image src={src} alt={alt} fill sizes={sizes} className="object-contain" />
    </div>
  );
}
