import React, { useMemo } from 'react';
import { encodeQrCode } from '../utils/qrCode';

/** Toujours noir sur blanc, marge comprise : c'est ce que lisent les appareils photo. */
export const QrCode: React.FC<{ value: string; label: string; className?: string }> = ({ value, label, className }) => {
  const modules = useMemo(() => encodeQrCode(value), [value]);
  if (!modules) return null;
  const size = modules.length + 8;
  const path = modules
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : '')))
    .join('');
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={className} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
};
