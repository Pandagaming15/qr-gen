import React, { useEffect, useRef } from 'react';
import { renderQRToCanvas } from '../lib/qrRenderer';
import type { QRDesignConfig } from '../types/qr';

interface QRCanvasPreviewProps {
  payload: string;
  design: QRDesignConfig;
  displaySize?: number;
  renderResolution?: number;
  showCheckerboard?: boolean;
  className?: string;
}

export const QRCanvasPreview: React.FC<QRCanvasPreviewProps> = ({
  payload,
  design,
  displaySize = 320,
  renderResolution = 640,
  showCheckerboard = true,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      renderQRToCanvas(canvas, payload, design, {
        targetSize: renderResolution,
      }).catch((err) => {
        console.error('QR render error:', err);
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [payload, design, renderResolution]);

  const useChecker = showCheckerboard && design.bgTransparent;

  return (
    <div
      className={`inline-flex items-center justify-center overflow-hidden ${
        useChecker ? 'alpha-checkerboard' : ''
      } ${className}`}
      style={{ width: displaySize, height: displaySize }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: displaySize, height: displaySize }}
        className="block"
        aria-label="Live QR code preview"
      />
    </div>
  );
};
