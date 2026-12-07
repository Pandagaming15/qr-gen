import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type {
  ErrorCorrectionLevel,
  QRDesignConfig,
  QREyeStyle,
  QRPatternStyle,
} from '../types/qr';

const imageCache = new Map<string, HTMLImageElement>();

export function loadImageCached(src: string): Promise<HTMLImageElement> {
  if (!src) return Promise.reject(new Error('Empty image source'));
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error('Failed to load logo image'));
    img.src = src;
  });
}

function sanitizeSvgString(svgText: string): string {
  // Strip script tags, foreignObject, and inline event handlers for safe embedding
  let cleaned = svgText
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');

  if (!/xmlns\s*=/.test(cleaned)) {
    cleaned = cleaned.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return cleaned;
}

/**
 * Processes an uploaded PNG (preserving full alpha transparency), SVG, JPG, or WebP.
 * Never flattens transparent images onto a white canvas.
 */
export async function processUploadedLogoFile(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  hasAlphaFormat: boolean;
}> {
  const validTypes = ['image/png', 'image/svg+xml', 'image/jpeg', 'image/webp'];
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const isSvg = file.type === 'image/svg+xml' || ext === 'svg';
  const isAllowed = validTypes.includes(file.type) || ['png', 'svg', 'jpg', 'jpeg', 'webp'].includes(ext);

  if (!isAllowed) {
    throw new Error('Unsupported logo format. Please upload PNG, SVG, JPG, or WebP.');
  }

  if (isSvg) {
    const text = await file.text();
    const cleaned = sanitizeSvgString(text);
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
    if (dataUrl.length > 260000) {
      throw new Error('SVG file is too large. Please optimize it under 180 KB.');
    }
    const img = await loadImageCached(dataUrl);
    return {
      dataUrl,
      width: img.naturalWidth || 256,
      height: img.naturalHeight || 256,
      hasAlphaFormat: true,
    };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageCached(rawDataUrl);
  const origW = img.naturalWidth || 256;
  const origH = img.naturalHeight || 256;
  const hasAlphaFormat = file.type === 'image/png' || file.type === 'image/webp' || ext === 'png' || ext === 'webp';

  // If already compact PNG/WebP, keep original dataUrl untouched to preserve exact pixel alpha
  if (rawDataUrl.length <= 220000 && origW <= 512 && origH <= 512 && (file.type === 'image/png' || ext === 'png')) {
    return {
      dataUrl: rawDataUrl,
      width: origW,
      height: origH,
      hasAlphaFormat: true,
    };
  }

  // Downscale onto a strictly transparent offscreen canvas and re-encode as RGBA PNG
  const maxDim = 420;
  const scale = Math.min(1, maxDim / Math.max(origW, origH));
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.clearRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const optimizedPng = canvas.toDataURL('image/png');
  if (optimizedPng.length > 260000) {
    // Second pass at 280px if image has dense photorealistic detail
    const scale2 = Math.min(1, 280 / Math.max(origW, origH));
    canvas.width = Math.max(1, Math.round(origW * scale2));
    canvas.height = Math.max(1, Math.round(origH * scale2));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
      hasAlphaFormat,
    };
  }

  return {
    dataUrl: optimizedPng,
    width: targetW,
    height: targetH,
    hasAlphaFormat,
  };
}

export interface QRMatrixResult {
  size: number;
  modules: Uint8Array;
}

export function createQRMatrix(
  payload: string,
  errorCorrection: ErrorCorrectionLevel
): QRMatrixResult {
  const safeText = payload.trim() || 'https://formaqr.studio';
  const qr = QRCode.create(safeText, { errorCorrectionLevel: errorCorrection });
  return {
    size: qr.modules.size,
    modules: qr.modules.data,
  };
}

function isInFinderZone(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawLeafPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawFinderEye(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  cellSize: number,
  eyeStyle: QREyeStyle,
  outerFill: string | CanvasGradient,
  innerFill: string | CanvasGradient
) {
  const outerSize = cellSize * 7;
  const holeSize = cellSize * 5;
  const holeOffset = cellSize;
  const innerSize = cellSize * 3;
  const innerOffset = cellSize * 2;
  const centerX = startX + outerSize / 2;
  const centerY = startY + outerSize / 2;

  ctx.save();
  ctx.fillStyle = outerFill;

  if (eyeStyle === 'circle') {
    ctx.beginPath();
    ctx.arc(centerX, centerY, outerSize / 2, 0, Math.PI * 2, false);
    ctx.arc(centerX, centerY, holeSize / 2, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    ctx.fillStyle = innerFill;
    ctx.beginPath();
    ctx.arc(centerX, centerY, innerSize / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (eyeStyle === 'diamond') {
    const chamfer = cellSize * 1.4;
    ctx.beginPath();
    ctx.moveTo(startX + chamfer, startY);
    ctx.lineTo(startX + outerSize - chamfer, startY);
    ctx.lineTo(startX + outerSize, startY + chamfer);
    ctx.lineTo(startX + outerSize, startY + outerSize - chamfer);
    ctx.lineTo(startX + outerSize - chamfer, startY + outerSize);
    ctx.lineTo(startX + chamfer, startY + outerSize);
    ctx.lineTo(startX, startY + outerSize - chamfer);
    ctx.lineTo(startX, startY + chamfer);
    ctx.closePath();

    const hChamfer = cellSize * 0.9;
    const hx = startX + holeOffset;
    const hy = startY + holeOffset;
    ctx.moveTo(hx + hChamfer, hy);
    ctx.lineTo(hx + holeSize - hChamfer, hy);
    ctx.lineTo(hx + holeSize, hy + hChamfer);
    ctx.lineTo(hx + holeSize, hy + holeSize - hChamfer);
    ctx.lineTo(hx + holeSize - hChamfer, hy + holeSize);
    ctx.lineTo(hx + hChamfer, hy + holeSize);
    ctx.lineTo(hx, hy + holeSize - hChamfer);
    ctx.lineTo(hx, hy + hChamfer);
    ctx.closePath();
    ctx.fill('evenodd');

    ctx.fillStyle = innerFill;
    const ix = startX + innerOffset;
    const iy = startY + innerOffset;
    const ic = cellSize * 0.65;
    ctx.beginPath();
    ctx.moveTo(ix + ic, iy);
    ctx.lineTo(ix + innerSize - ic, iy);
    ctx.lineTo(ix + innerSize, iy + ic);
    ctx.lineTo(ix + innerSize, iy + innerSize - ic);
    ctx.lineTo(ix + innerSize - ic, iy + innerSize);
    ctx.lineTo(ix + ic, iy + innerSize);
    ctx.lineTo(ix, iy + innerSize - ic);
    ctx.lineTo(ix, iy + ic);
    ctx.closePath();
    ctx.fill();
  } else if (eyeStyle === 'leaf') {
    // Use evenodd by building outer then inner subpath reversed via path winding
    ctx.beginPath();
    const rOut = cellSize * 2.1;
    ctx.moveTo(startX + rOut, startY);
    ctx.lineTo(startX + outerSize, startY);
    ctx.lineTo(startX + outerSize, startY + outerSize - rOut);
    ctx.quadraticCurveTo(startX + outerSize, startY + outerSize, startX + outerSize - rOut, startY + outerSize);
    ctx.lineTo(startX, startY + outerSize);
    ctx.lineTo(startX, startY + rOut);
    ctx.quadraticCurveTo(startX, startY, startX + rOut, startY);
    ctx.closePath();

    const hx = startX + holeOffset;
    const hy = startY + holeOffset;
    const rHole = cellSize * 1.4;
    ctx.moveTo(hx + rHole, hy);
    ctx.quadraticCurveTo(hx, hy, hx, hy + rHole);
    ctx.lineTo(hx, hy + holeSize);
    ctx.lineTo(hx + holeSize - rHole, hy + holeSize);
    ctx.quadraticCurveTo(hx + holeSize, hy + holeSize, hx + holeSize, hy + holeSize - rHole);
    ctx.lineTo(hx + holeSize, hy);
    ctx.closePath();
    ctx.fill('evenodd');

    ctx.fillStyle = innerFill;
    drawLeafPath(ctx, startX + innerOffset, startY + innerOffset, innerSize, innerSize, cellSize * 1.1);
    ctx.fill();
  } else {
    // square or rounded
    const outerRadius = eyeStyle === 'rounded' ? cellSize * 1.5 : 0;
    const holeRadius = eyeStyle === 'rounded' ? cellSize * 1.0 : 0;
    const innerRadius = eyeStyle === 'rounded' ? cellSize * 0.75 : 0;

    ctx.beginPath();
    if (outerRadius === 0) {
      ctx.rect(startX, startY, outerSize, outerSize);
      ctx.rect(startX + holeOffset, startY + holeOffset, holeSize, holeSize);
    } else {
      const r1 = outerRadius;
      ctx.moveTo(startX + r1, startY);
      ctx.lineTo(startX + outerSize - r1, startY);
      ctx.quadraticCurveTo(startX + outerSize, startY, startX + outerSize, startY + r1);
      ctx.lineTo(startX + outerSize, startY + outerSize - r1);
      ctx.quadraticCurveTo(startX + outerSize, startY + outerSize, startX + outerSize - r1, startY + outerSize);
      ctx.lineTo(startX + r1, startY + outerSize);
      ctx.quadraticCurveTo(startX, startY + outerSize, startX, startY + outerSize - r1);
      ctx.lineTo(startX, startY + r1);
      ctx.quadraticCurveTo(startX, startY, startX + r1, startY);
      ctx.closePath();

      const hx = startX + holeOffset;
      const hy = startY + holeOffset;
      const r2 = holeRadius;
      ctx.moveTo(hx + r2, hy);
      ctx.lineTo(hx + holeSize - r2, hy);
      ctx.quadraticCurveTo(hx + holeSize, hy, hx + holeSize, hy + r2);
      ctx.lineTo(hx + holeSize, hy + holeSize - r2);
      ctx.quadraticCurveTo(hx + holeSize, hy + holeSize, hx + holeSize - r2, hy + holeSize);
      ctx.lineTo(hx + r2, hy + holeSize);
      ctx.quadraticCurveTo(hx, hy + holeSize, hx, hy + holeSize - r2);
      ctx.lineTo(hx, hy + r2);
      ctx.quadraticCurveTo(hx, hy, hx + r2, hy);
      ctx.closePath();
    }
    ctx.fill('evenodd');

    ctx.fillStyle = innerFill;
    if (innerRadius === 0) {
      ctx.fillRect(startX + innerOffset, startY + innerOffset, innerSize, innerSize);
    } else {
      drawRoundedRectPath(ctx, startX + innerOffset, startY + innerOffset, innerSize, innerSize, innerRadius);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawDataModule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellSize: number,
  pattern: QRPatternStyle
) {
  const cx = x + cellSize / 2;
  const cy = y + cellSize / 2;

  switch (pattern) {
    case 'square':
      // Slight 0.35px bleed prevents subpixel hairline seams between adjacent squares
      ctx.fillRect(x, y, cellSize + 0.35, cellSize + 0.35);
      break;
    case 'rounded':
      drawRoundedRectPath(ctx, x + cellSize * 0.05, y + cellSize * 0.05, cellSize * 0.9, cellSize * 0.9, cellSize * 0.26);
      ctx.fill();
      break;
    case 'extra-rounded':
      drawRoundedRectPath(ctx, x + cellSize * 0.03, y + cellSize * 0.03, cellSize * 0.94, cellSize * 0.94, cellSize * 0.44);
      ctx.fill();
      break;
    case 'dots':
      ctx.beginPath();
      ctx.arc(cx, cy, cellSize * 0.39, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'circular':
      ctx.beginPath();
      ctx.arc(cx, cy, cellSize * 0.47, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'geometric': {
      const pad = cellSize * 0.06;
      const cut = cellSize * 0.24;
      const x0 = x + pad;
      const y0 = y + pad;
      const s = cellSize - pad * 2;
      ctx.beginPath();
      ctx.moveTo(x0 + cut, y0);
      ctx.lineTo(x0 + s - cut, y0);
      ctx.lineTo(x0 + s, y0 + cut);
      ctx.lineTo(x0 + s, y0 + s - cut);
      ctx.lineTo(x0 + s - cut, y0 + s);
      ctx.lineTo(x0 + cut, y0 + s);
      ctx.lineTo(x0, y0 + s - cut);
      ctx.lineTo(x0, y0 + cut);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
}

function createForegroundFill(
  ctx: CanvasRenderingContext2D,
  design: QRDesignConfig,
  canvasSize: number
): string | CanvasGradient {
  if (!design.fgGradientEnabled) {
    return design.fgColor;
  }
  if (design.fgGradientType === 'radial') {
    const grad = ctx.createRadialGradient(
      canvasSize / 2,
      canvasSize / 2,
      canvasSize * 0.05,
      canvasSize / 2,
      canvasSize / 2,
      canvasSize * 0.58
    );
    grad.addColorStop(0, design.fgColor);
    grad.addColorStop(1, design.fgGradientColor2);
    return grad;
  }
  const rad = ((design.fgGradientAngle % 360) * Math.PI) / 180;
  const cx = canvasSize / 2;
  const cy = canvasSize / 2;
  const r = canvasSize * 0.5;
  const x0 = cx - Math.cos(rad) * r;
  const y0 = cy - Math.sin(rad) * r;
  const x1 = cx + Math.cos(rad) * r;
  const y1 = cy + Math.sin(rad) * r;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, design.fgColor);
  grad.addColorStop(1, design.fgGradientColor2);
  return grad;
}

export interface RenderOptions {
  targetSize?: number;
  forceTransparentBg?: boolean;
}

/**
 * Renders the complete QR code + optional transparent PNG/SVG logo onto an HTMLCanvasElement.
 * Preserves full alpha channel when bgTransparent or logo.bgMode === 'transparent'.
 */
export async function renderQRToCanvas(
  canvas: HTMLCanvasElement,
  payload: string,
  design: QRDesignConfig,
  options: RenderOptions = {}
): Promise<void> {
  const size = options.targetSize || design.size || 512;
  const bgTransparent = options.forceTransparentBg ?? design.bgTransparent;

  if (canvas.width !== size) canvas.width = size;
  if (canvas.height !== size) canvas.height = size;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  // Always start with 100% transparent alpha buffer
  ctx.clearRect(0, 0, size, size);

  if (!bgTransparent) {
    ctx.fillStyle = design.bgColor || '#ffffff';
    ctx.fillRect(0, 0, size, size);
  }

  const matrix = createQRMatrix(payload, design.errorCorrection);
  const count = matrix.size;
  const quiet = Math.max(0, Math.min(12, design.quietZone));
  const totalModules = count + quiet * 2;
  const cellSize = size / totalModules;
  const originOffset = quiet * cellSize;

  // Compute logo bounding geometry upfront so we can cleanly skip covered data modules
  let logoImg: HTMLImageElement | null = null;
  let logoBox: {
    containerX: number;
    containerY: number;
    containerW: number;
    containerH: number;
    imgX: number;
    imgY: number;
    imgW: number;
    imgH: number;
    radiusPx: number;
  } | null = null;

  if (design.logo.enabled && design.logo.dataUrl) {
    try {
      logoImg = await loadImageCached(design.logo.dataUrl);
      const qrInnerPx = count * cellSize;
      const maxLogoW = qrInnerPx * design.logo.sizeRatio;
      const natW = logoImg.naturalWidth || 256;
      const natH = logoImg.naturalHeight || 256;
      const aspect = natW / natH;

      let imgW = maxLogoW;
      let imgH = maxLogoW / aspect;
      if (imgH > maxLogoW) {
        imgH = maxLogoW;
        imgW = maxLogoW * aspect;
      }

      const pad = (design.logo.padding / 512) * size;
      const containerW =
        design.logo.shape === 'circle' ? Math.max(imgW, imgH) + pad * 2 : imgW + pad * 2;
      const containerH =
        design.logo.shape === 'circle' ? Math.max(imgW, imgH) + pad * 2 : imgH + pad * 2;

      const centerShiftX = (design.logo.offsetX / 100) * qrInnerPx;
      const centerShiftY = (design.logo.offsetY / 100) * qrInnerPx;
      const cx = size / 2 + centerShiftX;
      const cy = size / 2 + centerShiftY;

      const containerX = cx - containerW / 2;
      const containerY = cy - containerH / 2;
      const imgX = cx - imgW / 2;
      const imgY = cy - imgH / 2;

      let radiusPx = 0;
      if (design.logo.shape === 'circle') {
        radiusPx = Math.max(containerW, containerH) / 2;
      } else if (design.logo.shape === 'rounded') {
        radiusPx = (design.logo.borderRadius / 100) * (Math.min(containerW, containerH) / 2);
      } else if (design.logo.shape === 'none') {
        radiusPx = (design.logo.borderRadius / 100) * (Math.min(containerW, containerH) / 2);
      }

      logoBox = {
        containerX,
        containerY,
        containerW,
        containerH,
        imgX,
        imgY,
        imgW,
        imgH,
        radiusPx,
      };
    } catch {
      logoImg = null;
      logoBox = null;
    }
  }

  const fgFill = createForegroundFill(ctx, design, size);
  ctx.fillStyle = fgFill;

  // Render data modules (skipping 7x7 finder zones and the center logo cutout area)
  const cutoutBuffer = cellSize * 0.2;
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (isInFinderZone(row, col, count)) continue;
      const isDark = matrix.modules[row * count + col] === 1;
      if (!isDark) continue;

      const x = originOffset + col * cellSize;
      const y = originOffset + row * cellSize;

      if (logoBox) {
        const modCenterX = x + cellSize / 2;
        const modCenterY = y + cellSize / 2;
        if (design.logo.shape === 'circle') {
          const lcx = logoBox.containerX + logoBox.containerW / 2;
          const lcy = logoBox.containerY + logoBox.containerH / 2;
          const rad = logoBox.containerW / 2 + cutoutBuffer;
          const dist = Math.hypot(modCenterX - lcx, modCenterY - lcy);
          if (dist < rad) continue;
        } else {
          if (
            x + cellSize > logoBox.containerX - cutoutBuffer &&
            x < logoBox.containerX + logoBox.containerW + cutoutBuffer &&
            y + cellSize > logoBox.containerY - cutoutBuffer &&
            y < logoBox.containerY + logoBox.containerH + cutoutBuffer
          ) {
            continue;
          }
        }
      }

      drawDataModule(ctx, x, y, cellSize, design.pattern);
    }
  }

  // Render the 3 Finder Eyes
  const eyeOuter = design.separateEyeColor ? design.eyeOuterColor : fgFill;
  const eyeInner = design.separateEyeColor ? design.eyeInnerColor : fgFill;
  drawFinderEye(ctx, originOffset, originOffset, cellSize, design.eyeStyle, eyeOuter, eyeInner);
  drawFinderEye(
    ctx,
    originOffset + (count - 7) * cellSize,
    originOffset,
    cellSize,
    design.eyeStyle,
    eyeOuter,
    eyeInner
  );
  drawFinderEye(
    ctx,
    originOffset,
    originOffset + (count - 7) * cellSize,
    cellSize,
    design.eyeStyle,
    eyeOuter,
    eyeInner
  );

  // Render Center Logo (strictly honoring transparent PNG alpha channel!)
  if (logoImg && logoBox) {
    ctx.save();

    // Only paint a background behind the logo if explicitly chosen ('white' or 'custom')
    if (design.logo.bgMode === 'white' || design.logo.bgMode === 'custom') {
      ctx.fillStyle = design.logo.bgMode === 'white' ? '#ffffff' : design.logo.bgColor;
      if (design.logo.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(
          logoBox.containerX + logoBox.containerW / 2,
          logoBox.containerY + logoBox.containerH / 2,
          logoBox.containerW / 2,
          0,
          Math.PI * 2
        );
        ctx.fill();
      } else {
        drawRoundedRectPath(
          ctx,
          logoBox.containerX,
          logoBox.containerY,
          logoBox.containerW,
          logoBox.containerH,
          logoBox.radiusPx
        );
        ctx.fill();
      }
    }

    // Clip logo image cleanly when rounded or circular container shape is selected
    if (design.logo.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(
        logoBox.containerX + logoBox.containerW / 2,
        logoBox.containerY + logoBox.containerH / 2,
        logoBox.containerW / 2,
        0,
        Math.PI * 2
      );
      ctx.clip();
    } else if (logoBox.radiusPx > 0) {
      drawRoundedRectPath(
        ctx,
        logoBox.containerX,
        logoBox.containerY,
        logoBox.containerW,
        logoBox.containerH,
        logoBox.radiusPx
      );
      ctx.clip();
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logoImg, logoBox.imgX, logoBox.imgY, logoBox.imgW, logoBox.imgH);
    ctx.restore();

    // Optional border stroke around logo container
    if (design.logo.borderWidth > 0) {
      ctx.save();
      const scaledBorder = (design.logo.borderWidth / 512) * size;
      ctx.strokeStyle = design.logo.borderColor || '#0f172a';
      ctx.lineWidth = scaledBorder;
      if (design.logo.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(
          logoBox.containerX + logoBox.containerW / 2,
          logoBox.containerY + logoBox.containerH / 2,
          logoBox.containerW / 2 - scaledBorder / 2,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      } else {
        drawRoundedRectPath(
          ctx,
          logoBox.containerX + scaledBorder / 2,
          logoBox.containerY + scaledBorder / 2,
          logoBox.containerW - scaledBorder,
          logoBox.containerH - scaledBorder,
          Math.max(0, logoBox.radiusPx - scaledBorder / 2)
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/**
 * Generates clean vector SVG markup preserving transparent backgrounds & embedded logos.
 */
export async function renderQRToSVG(
  payload: string,
  design: QRDesignConfig,
  options: RenderOptions = {}
): Promise<string> {
  const size = options.targetSize || design.size || 512;
  const bgTransparent = options.forceTransparentBg ?? design.bgTransparent;

  const matrix = createQRMatrix(payload, design.errorCorrection);
  const count = matrix.size;
  const quiet = Math.max(0, Math.min(12, design.quietZone));
  const totalModules = count + quiet * 2;
  const cell = size / totalModules;
  const origin = quiet * cell;

  let logoBox: {
    cx: number;
    cy: number;
    cw: number;
    ch: number;
    ix: number;
    iy: number;
    iw: number;
    ih: number;
    r: number;
  } | null = null;

  if (design.logo.enabled && design.logo.dataUrl) {
    try {
      const img = await loadImageCached(design.logo.dataUrl);
      const qrInnerPx = count * cell;
      const maxW = qrInnerPx * design.logo.sizeRatio;
      const aspect = (img.naturalWidth || 256) / (img.naturalHeight || 256);
      let iw = maxW;
      let ih = maxW / aspect;
      if (ih > maxW) {
        ih = maxW;
        iw = maxW * aspect;
      }
      const pad = (design.logo.padding / 512) * size;
      const cw = design.logo.shape === 'circle' ? Math.max(iw, ih) + pad * 2 : iw + pad * 2;
      const ch = design.logo.shape === 'circle' ? Math.max(iw, ih) + pad * 2 : ih + pad * 2;
      const cx = size / 2 + (design.logo.offsetX / 100) * qrInnerPx;
      const cy = size / 2 + (design.logo.offsetY / 100) * qrInnerPx;
      const r =
        design.logo.shape === 'circle'
          ? Math.max(cw, ch) / 2
          : (design.logo.borderRadius / 100) * (Math.min(cw, ch) / 2);

      logoBox = {
        cx,
        cy,
        cw,
        ch,
        ix: cx - iw / 2,
        iy: cy - ih / 2,
        iw,
        ih,
        r,
      };
    } catch {
      logoBox = null;
    }
  }

  const defs: string[] = [];
  let fgPaint = design.fgColor;
  if (design.fgGradientEnabled) {
    fgPaint = 'url(#qr-fg-grad)';
    if (design.fgGradientType === 'radial') {
      defs.push(
        `<radialGradient id="qr-fg-grad" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="${design.fgColor}"/><stop offset="100%" stop-color="${design.fgGradientColor2}"/></radialGradient>`
      );
    } else {
      const rad = ((design.fgGradientAngle % 360) * Math.PI) / 180;
      const x1 = (50 - Math.cos(rad) * 50).toFixed(1);
      const y1 = (50 - Math.sin(rad) * 50).toFixed(1);
      const x2 = (50 + Math.cos(rad) * 50).toFixed(1);
      const y2 = (50 + Math.sin(rad) * 50).toFixed(1);
      defs.push(
        `<linearGradient id="qr-fg-grad" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%"><stop offset="0%" stop-color="${design.fgColor}"/><stop offset="100%" stop-color="${design.fgGradientColor2}"/></linearGradient>`
      );
    }
  }

  const shapes: string[] = [];
  const cutoutBuffer = cell * 0.2;

  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (isInFinderZone(row, col, count)) continue;
      if (matrix.modules[row * count + col] !== 1) continue;

      const x = origin + col * cell;
      const y = origin + row * cell;

      if (logoBox) {
        const mcx = x + cell / 2;
        const mcy = y + cell / 2;
        const lx = logoBox.cx - logoBox.cw / 2;
        const ly = logoBox.cy - logoBox.ch / 2;
        if (design.logo.shape === 'circle') {
          if (Math.hypot(mcx - logoBox.cx, mcy - logoBox.cy) < logoBox.cw / 2 + cutoutBuffer) {
            continue;
          }
        } else if (
          x + cell > lx - cutoutBuffer &&
          x < lx + logoBox.cw + cutoutBuffer &&
          y + cell > ly - cutoutBuffer &&
          y < ly + logoBox.ch + cutoutBuffer
        ) {
          continue;
        }
      }

      if (design.pattern === 'dots' || design.pattern === 'circular') {
        const rad = cell * (design.pattern === 'circular' ? 0.47 : 0.39);
        shapes.push(
          `<circle cx="${(x + cell / 2).toFixed(2)}" cy="${(y + cell / 2).toFixed(2)}" r="${rad.toFixed(2)}" fill="${fgPaint}"/>`
        );
      } else if (design.pattern === 'geometric') {
        const pad = cell * 0.06;
        const cut = cell * 0.24;
        const x0 = x + pad;
        const y0 = y + pad;
        const s = cell - pad * 2;
        const pts = [
          `${(x0 + cut).toFixed(2)},${y0.toFixed(2)}`,
          `${(x0 + s - cut).toFixed(2)},${y0.toFixed(2)}`,
          `${(x0 + s).toFixed(2)},${(y0 + cut).toFixed(2)}`,
          `${(x0 + s).toFixed(2)},${(y0 + s - cut).toFixed(2)}`,
          `${(x0 + s - cut).toFixed(2)},${(y0 + s).toFixed(2)}`,
          `${(x0 + cut).toFixed(2)},${(y0 + s).toFixed(2)}`,
          `${x0.toFixed(2)},${(y0 + s - cut).toFixed(2)}`,
          `${x0.toFixed(2)},${(y0 + cut).toFixed(2)}`,
        ].join(' ');
        shapes.push(`<polygon points="${pts}" fill="${fgPaint}"/>`);
      } else {
        const rx =
          design.pattern === 'square'
            ? 0
            : design.pattern === 'rounded'
            ? cell * 0.26
            : cell * 0.44;
        const pad = design.pattern === 'square' ? 0 : cell * 0.04;
        const w = design.pattern === 'square' ? cell + 0.2 : cell - pad * 2;
        shapes.push(
          `<rect x="${(x + pad).toFixed(2)}" y="${(y + pad).toFixed(2)}" width="${w.toFixed(2)}" height="${w.toFixed(2)}"${rx > 0 ? ` rx="${rx.toFixed(2)}"` : ''} fill="${fgPaint}"/>`
        );
      }
    }
  }

  // Vector Finder Eyes
  const eyeOuter = design.separateEyeColor ? design.eyeOuterColor : fgPaint;
  const eyeInner = design.separateEyeColor ? design.eyeInnerColor : fgPaint;
  const eyePositions = [
    [origin, origin],
    [origin + (count - 7) * cell, origin],
    [origin, origin + (count - 7) * cell],
  ];

  for (const [ex, ey] of eyePositions) {
    const outerS = cell * 7;
    const holeS = cell * 5;
    const innerS = cell * 3;
    const cx = ex + outerS / 2;
    const cy = ey + outerS / 2;
    if (design.eyeStyle === 'circle') {
      shapes.push(
        `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(cell * 3).toFixed(2)}" fill="none" stroke="${eyeOuter}" stroke-width="${cell.toFixed(2)}"/>`
      );
      shapes.push(
        `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(innerS / 2).toFixed(2)}" fill="${eyeInner}"/>`
      );
    } else {
      const outerRx =
        design.eyeStyle === 'rounded'
          ? cell * 1.4
          : design.eyeStyle === 'leaf'
          ? cell * 1.6
          : design.eyeStyle === 'diamond'
          ? cell * 0.8
          : 0;
      const innerRx =
        design.eyeStyle === 'rounded'
          ? cell * 0.7
          : design.eyeStyle === 'leaf'
          ? cell * 0.9
          : design.eyeStyle === 'diamond'
          ? cell * 0.4
          : 0;
      shapes.push(
        `<rect x="${(ex + cell * 0.5).toFixed(2)}" y="${(ey + cell * 0.5).toFixed(2)}" width="${(outerS - cell).toFixed(2)}" height="${(outerS - cell).toFixed(2)}"${outerRx > 0 ? ` rx="${outerRx.toFixed(2)}"` : ''} fill="none" stroke="${eyeOuter}" stroke-width="${cell.toFixed(2)}"/>`
      );
      shapes.push(
        `<rect x="${(ex + cell * 2).toFixed(2)}" y="${(ey + cell * 2).toFixed(2)}" width="${innerS.toFixed(2)}" height="${innerS.toFixed(2)}"${innerRx > 0 ? ` rx="${innerRx.toFixed(2)}"` : ''} fill="${eyeInner}"/>`
      );
    }
  }

  // Logo SVG element
  let logoMarkup = '';
  if (logoBox && design.logo.dataUrl) {
    const lx = logoBox.cx - logoBox.cw / 2;
    const ly = logoBox.cy - logoBox.ch / 2;
    if (design.logo.shape === 'circle') {
      defs.push(
        `<clipPath id="qr-logo-clip"><circle cx="${logoBox.cx.toFixed(2)}" cy="${logoBox.cy.toFixed(2)}" r="${(logoBox.cw / 2).toFixed(2)}"/></clipPath>`
      );
    } else if (logoBox.r > 0) {
      defs.push(
        `<clipPath id="qr-logo-clip"><rect x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${logoBox.cw.toFixed(2)}" height="${logoBox.ch.toFixed(2)}" rx="${logoBox.r.toFixed(2)}"/></clipPath>`
      );
    }

    if (design.logo.bgMode === 'white' || design.logo.bgMode === 'custom') {
      const lBg = design.logo.bgMode === 'white' ? '#ffffff' : design.logo.bgColor;
      if (design.logo.shape === 'circle') {
        logoMarkup += `<circle cx="${logoBox.cx.toFixed(2)}" cy="${logoBox.cy.toFixed(2)}" r="${(logoBox.cw / 2).toFixed(2)}" fill="${lBg}"/>`;
      } else {
        logoMarkup += `<rect x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${logoBox.cw.toFixed(2)}" height="${logoBox.ch.toFixed(2)}" rx="${logoBox.r.toFixed(2)}" fill="${lBg}"/>`;
      }
    }

    const clipAttr =
      design.logo.shape === 'circle' || logoBox.r > 0 ? ' clip-path="url(#qr-logo-clip)"' : '';
    const safeHref = design.logo.dataUrl.replace(/"/g, '&quot;');
    logoMarkup += `<image href="${safeHref}" x="${logoBox.ix.toFixed(2)}" y="${logoBox.iy.toFixed(2)}" width="${logoBox.iw.toFixed(2)}" height="${logoBox.ih.toFixed(2)}" preserveAspectRatio="xMidYMid meet"${clipAttr}/>`;

    if (design.logo.borderWidth > 0) {
      const sw = (design.logo.borderWidth / 512) * size;
      const stroke = design.logo.borderColor || '#0f172a';
      if (design.logo.shape === 'circle') {
        logoMarkup += `<circle cx="${logoBox.cx.toFixed(2)}" cy="${logoBox.cy.toFixed(2)}" r="${(logoBox.cw / 2 - sw / 2).toFixed(2)}" fill="none" stroke="${stroke}" stroke-width="${sw.toFixed(2)}"/>`;
      } else {
        logoMarkup += `<rect x="${(lx + sw / 2).toFixed(2)}" y="${(ly + sw / 2).toFixed(2)}" width="${(logoBox.cw - sw).toFixed(2)}" height="${(logoBox.ch - sw).toFixed(2)}" rx="${Math.max(0, logoBox.r - sw / 2).toFixed(2)}" fill="none" stroke="${stroke}" stroke-width="${sw.toFixed(2)}"/>`;
      }
    }
  }

  const bgRect = bgTransparent
    ? ''
    : `<rect width="${size}" height="${size}" fill="${design.bgColor || '#ffffff'}"/>`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`,
    defs.length ? `<defs>${defs.join('')}</defs>` : '',
    bgRect,
    shapes.join(''),
    logoMarkup,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportQRCode(params: {
  format: 'png' | 'transparent-png' | 'svg' | 'pdf';
  filename: string;
  payload: string;
  design: QRDesignConfig;
  exportSize: number;
  title?: string;
  subtitle?: string;
}) {
  const { format, filename, payload, design, exportSize, title, subtitle } = params;
  const safeName = (filename || 'qr-code').replace(/[^a-zA-Z0-9_\-]/g, '-').toLowerCase();

  if (format === 'svg') {
    const svg = await renderQRToSVG(payload, design, { targetSize: exportSize });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${safeName}.svg`);
    return;
  }

  if (format === 'png' || format === 'transparent-png') {
    const canvas = document.createElement('canvas');
    await renderQRToCanvas(canvas, payload, design, {
      targetSize: exportSize,
      forceTransparentBg: format === 'transparent-png' ? true : design.bgTransparent,
    });
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to generate PNG blob'))),
        'image/png'
      );
    });
    triggerDownload(blob, `${safeName}${format === 'transparent-png' ? '-transparent' : ''}.png`);
    return;
  }

  // PDF Export
  const canvas = document.createElement('canvas');
  await renderQRToCanvas(canvas, payload, {
    ...design,
    bgTransparent: false,
    bgColor: design.bgTransparent ? '#ffffff' : design.bgColor,
  }, {
    targetSize: Math.max(1024, exportSize),
    forceTransparentBg: false,
  });
  const imgData = canvas.toDataURL('image/png');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const qrMm = 120;
  const x = (pageW - qrMm) / 2;
  const y = 55;

  if (title) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(title.slice(0, 60), pageW / 2, 36, { align: 'center' });
  }
  doc.addImage(imgData, 'PNG', x, y, qrMm, qrMm);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(subtitle.slice(0, 85), pageW / 2, y + qrMm + 14, { align: 'center' });
  }
  doc.save(`${safeName}.pdf`);
}
