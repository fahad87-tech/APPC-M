import { AutotrackConfig, AutotrackMatchResult, AutotrackTemplate, Point2D } from '../types/physics';

export interface FramePixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface TemplateDimensions {
  width: number;
  height: number;
}

function clampTemplateDim(val: number): number {
  const rounded = Math.round(val / 2) * 2;
  return Math.max(12, Math.min(80, rounded));
}

/**
 * Asynchronously seeks an HTMLVideoElement to a target time and waits cleanly for the
 * decoded frame to be ready for 2D canvas drawing.
 * Never deadlocks on paused videos (avoids requestVideoFrameCallback after seeked).
 */
export function seekVideoFrame(video: HTMLVideoElement, targetTime: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout>;
    let rafId: number | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      video.removeEventListener('seeked', onSeeked);
      resolve(ok);
    };

    const schedulePaintResolve = () => {
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(() => finish(true));
      } else {
        finish(true);
      }
    };

    const onSeeked = () => {
      // Keep safety timeout alive until rAF actually completes (handles background tab throttling)
      schedulePaintResolve();
    };

    timeoutId = setTimeout(() => {
      finish(false);
    }, 350);

    if (Math.abs(video.currentTime - targetTime) < 0.0002 && !video.seeking) {
      schedulePaintResolve();
      return;
    }

    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = targetTime;
  });
}

/**
 * Builds normalized 2D Gaussian radial weights so pixels at the center of the selected
 * target box dominate over background corners (e.g. ruler ticks, track rails, grid lines).
 */
export function createGaussianWeights(width: number, height: number): Float32Array {
  const weights = new Float32Array(width * height);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const sigX = Math.max(2.0, width * 0.34);
  const sigY = Math.max(2.0, height * 0.34);

  let sum = 0;
  for (let y = 0; y < height; y++) {
    const dy = (y - cy) / sigY;
    const dy2 = dy * dy;
    for (let x = 0; x < width; x++) {
      const dx = (x - cx) / sigX;
      const w = Math.exp(-(dx * dx + dy2));
      weights[y * width + x] = w;
      sum += w;
    }
  }

  const invSum = sum > 0 ? 1 / sum : 1;
  for (let i = 0; i < weights.length; i++) {
    weights[i] *= invSum;
  }
  return weights;
}

/**
 * Extracts a rectangular grayscale buffer for the full frame (used for foreground motion cues).
 */
function extractFrameGray(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const count = width * height;
  const gray = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }
  return gray;
}

/**
 * Pure pixel-buffer template extractor (usable in both browser Canvas and Node tests).
 */
export function extractTemplateFromPixels(
  frame: FramePixelBuffer,
  center: Point2D,
  templateSizeOrDims: number | TemplateDimensions = 24,
  frameNumber = 0,
  timeSec = 0
): AutotrackTemplate | null {
  const reqW = typeof templateSizeOrDims === 'number' ? templateSizeOrDims : templateSizeOrDims.width;
  const reqH = typeof templateSizeOrDims === 'number' ? templateSizeOrDims : templateSizeOrDims.height;
  const tW = Math.min(frame.width, clampTemplateDim(reqW));
  const tH = Math.min(frame.height, clampTemplateDim(reqH));
  const halfW = Math.floor(tW / 2);
  const halfH = Math.floor(tH / 2);

  const sx = Math.max(0, Math.min(frame.width - tW, Math.round(center.x - halfW)));
  const sy = Math.max(0, Math.min(frame.height - tH, Math.round(center.y - halfH)));

  const patchData = new Uint8ClampedArray(tW * tH * 4);
  for (let row = 0; row < tH; row++) {
    const srcOffset = ((sy + row) * frame.width + sx) * 4;
    const dstOffset = row * tW * 4;
    patchData.set(frame.data.subarray(srcOffset, srcOffset + tW * 4), dstOffset);
  }

  const anchorCopy = new Uint8ClampedArray(patchData);
  const imageData = { data: patchData, width: tW, height: tH } as ImageData;
  const anchorImageData = { data: anchorCopy, width: tW, height: tH } as ImageData;

  return {
    imageData,
    anchorImageData,
    width: tW,
    height: tH,
    centerPx: { x: center.x, y: center.y },
    frame: frameNumber,
    time: timeSec,
    prevFrameGray: extractFrameGray(frame.data, frame.width, frame.height),
    prevFrameWidth: frame.width,
    prevFrameHeight: frame.height,
  };
}

/**
 * Grabs template image data and an immutable anchor copy from a video element.
 */
export function extractTemplate(
  video: HTMLVideoElement,
  center: Point2D,
  templateSizeOrDims: number | TemplateDimensions = 24,
  fps = 30,
  explicitFrame?: number,
  explicitTime?: number
): AutotrackTemplate | null {
  const vWidth = video.videoWidth || 960;
  const vHeight = video.videoHeight || 540;
  const ctx = getOffscreenCanvas(vWidth, vHeight);
  if (!ctx) return null;

  try {
    ctx.drawImage(video, 0, 0, vWidth, vHeight);
  } catch (e) {
    console.error('Failed to capture video frame for autotrack', e);
    return null;
  }

  const fullFrame = ctx.getImageData(0, 0, vWidth, vHeight);
  const frameNum = explicitFrame !== undefined ? explicitFrame : Math.round(video.currentTime * fps);
  const timeSec = explicitTime !== undefined ? explicitTime : video.currentTime;

  const tpl = extractTemplateFromPixels(
    { data: fullFrame.data, width: vWidth, height: vHeight },
    center,
    templateSizeOrDims,
    frameNum,
    timeSec
  );
  if (!tpl) return null;

  // Convert plain ImageData-shaped objects into real browser ImageData instances when available
  if (typeof ImageData !== 'undefined') {
    tpl.imageData = new ImageData(new Uint8ClampedArray(tpl.imageData.data), tpl.width, tpl.height);
    if (tpl.anchorImageData) {
      tpl.anchorImageData = new ImageData(
        new Uint8ClampedArray(tpl.anchorImageData.data),
        tpl.width,
        tpl.height
      );
    }
  }
  return tpl;
}

/**
 * Evaluates weighted RGB+Luma ZNCC, spatial gradient correlation, and color/contrast fidelity
 * between a template patch and a candidate patch of identical dimensions.
 */
export function computeWeightedPatchSimilarity(
  templateData: Uint8ClampedArray,
  candidateData: Uint8ClampedArray,
  width: number,
  height: number,
  weights: Float32Array
): number {
  const count = width * height;
  const lumaT = new Float32Array(count);
  const lumaC = new Float32Array(count);

  let meanTl = 0, meanCl = 0;
  let meanTr = 0, meanCr = 0;
  let meanTg = 0, meanCg = 0;
  let meanTb = 0, meanCb = 0;
  let colorMAD = 0;

  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    const w = weights[i];
    const tr = templateData[idx], tg = templateData[idx + 1], tb = templateData[idx + 2];
    const cr = candidateData[idx], cg = candidateData[idx + 1], cb = candidateData[idx + 2];

    const lt = 0.299 * tr + 0.587 * tg + 0.114 * tb;
    const lc = 0.299 * cr + 0.587 * cg + 0.114 * cb;

    lumaT[i] = lt;
    lumaC[i] = lc;

    meanTl += w * lt;
    meanCl += w * lc;
    meanTr += w * tr;
    meanCr += w * cr;
    meanTg += w * tg;
    meanCg += w * cg;
    meanTb += w * tb;
    meanCb += w * cb;

    colorMAD += w * ((Math.abs(tr - cr) + Math.abs(tg - cg) + Math.abs(tb - cb)) / 3);
  }

  let numL = 0, denTl = 0, denCl = 0;
  let numR = 0, denTr = 0, denCr = 0;
  let numG = 0, denTg = 0, denCg = 0;
  let numB = 0, denTb = 0, denCb = 0;

  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    const w = weights[i];

    const dlt = lumaT[i] - meanTl;
    const dlc = lumaC[i] - meanCl;
    numL += w * dlt * dlc;
    denTl += w * dlt * dlt;
    denCl += w * dlc * dlc;

    const dtr = templateData[idx] - meanTr;
    const dcr = candidateData[idx] - meanCr;
    numR += w * dtr * dcr;
    denTr += w * dtr * dtr;
    denCr += w * dcr * dcr;

    const dtg = templateData[idx + 1] - meanTg;
    const dcg = candidateData[idx + 1] - meanCg;
    numG += w * dtg * dcg;
    denTg += w * dtg * dtg;
    denCg += w * dcg * dcg;

    const dtb = templateData[idx + 2] - meanTb;
    const dcb = candidateData[idx + 2] - meanCb;
    numB += w * dtb * dcb;
    denTb += w * dtb * dtb;
    denCb += w * dcb * dcb;
  }

  const dL = Math.sqrt(denTl * denCl);
  const scoreLuma = dL > 1e-4 ? numL / dL : 1 - Math.min(1, colorMAD / 64);

  const dR = Math.sqrt(denTr * denCr);
  const dG = Math.sqrt(denTg * denCg);
  const dB = Math.sqrt(denTb * denCb);

  const scoreR = dR > 1e-4 ? numR / dR : scoreLuma;
  const scoreG = dG > 1e-4 ? numG / dG : scoreLuma;
  const scoreB = dB > 1e-4 ? numB / dB : scoreLuma;

  const scoreZNCC = 0.65 * ((scoreR + scoreG + scoreB) / 3) + 0.35 * scoreLuma;

  // Spatial gradient cosine similarity locks onto object boundaries rather than flat regions
  let numGrad = 0, denGradT = 0, denGradC = 0;
  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = rowOff + x;
      const w = weights[i];
      const gtx = lumaT[i + 1] - lumaT[i - 1];
      const gty = lumaT[i + width] - lumaT[i - width];
      const gcx = lumaC[i + 1] - lumaC[i - 1];
      const gcy = lumaC[i + width] - lumaC[i - width];

      numGrad += w * (gtx * gcx + gty * gcy);
      denGradT += w * (gtx * gtx + gty * gty);
      denGradC += w * (gcx * gcx + gcy * gcy);
    }
  }
  const dGrad = Math.sqrt(denGradT * denGradC);
  const scoreGrad = dGrad > 1e-3 ? numGrad / dGrad : scoreZNCC;

  // Color fidelity & contrast preservation prevent low-contrast static walls/rulers from masquerading
  const colorFidelity = Math.exp(-colorMAD / 48);
  const stdT = Math.sqrt(Math.max(1e-4, denTl));
  const stdC = Math.sqrt(Math.max(1e-4, denCl));
  const contrastRatio = Math.min(stdT, stdC) / Math.max(stdT, stdC);
  const contrastGate = stdT > 4 || stdC > 4 ? 0.85 + 0.15 * contrastRatio : 1.0;

  const combined = (0.56 * scoreZNCC + 0.24 * scoreGrad + 0.20 * colorFidelity) * contrastGate;
  return Math.max(-1, Math.min(1, combined));
}

// Reusable offscreen canvas cache
let cachedCanvas: HTMLCanvasElement | null = null;
let cachedCtx: CanvasRenderingContext2D | null = null;

function getOffscreenCanvas(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!cachedCanvas) {
    cachedCanvas = document.createElement('canvas');
  }
  if (cachedCanvas.width !== width || cachedCanvas.height !== height) {
    cachedCanvas.width = width;
    cachedCanvas.height = height;
    cachedCtx = null;
  }
  if (!cachedCtx) {
    cachedCtx = cachedCanvas.getContext('2d', { willReadFrequently: true });
  }
  return cachedCtx;
}

/**
 * Pure pixel-buffer multi-pass tracker:
 * 1. Center-weighted anchor + working template scoring (eliminates background lock & drift)
 * 2. Coarse-to-fine search over top-K peaks (prevents skipping small fast targets)
 * 3. Spatial continuity prior + foreground motion cue (beats repeating ruler ticks / grid lines)
 * 4. Bounce/impact fallback re-search around `lastCenter` when prediction overshoots
 * 5. Sub-pixel 2D parabolic peak interpolation
 */
export function matchTemplatePixels(
  frame: FramePixelBuffer,
  template: AutotrackTemplate,
  predictedCenter: Point2D,
  config: AutotrackConfig,
  lastCenter?: Point2D
): AutotrackMatchResult {
  const vWidth = frame.width;
  const vHeight = frame.height;
  const tW = template.width;
  const tH = template.height;
  const halfTW = Math.floor(tW / 2);
  const halfTH = Math.floor(tH / 2);
  const tPixels = tW * tH;

  const weights = createGaussianWeights(tW, tH);
  const workingData = template.imageData.data;
  const anchorData = template.anchorImageData ? template.anchorImageData.data : null;
  const hasPrevGray =
    template.prevFrameGray &&
    template.prevFrameWidth === vWidth &&
    template.prevFrameHeight === vHeight;
  const prevGray = hasPrevGray ? template.prevFrameGray! : null;

  const candidateBuf = new Uint8ClampedArray(tPixels * 4);
  const searchRadius = Math.max(20, config.searchRadius);

  const runWindowSearch = (center: Point2D, radius: number) => {
    const startX = Math.max(halfTW, Math.min(vWidth - halfTW - 1, Math.round(center.x - radius)));
    const endX = Math.max(halfTW, Math.min(vWidth - halfTW - 1, Math.round(center.x + radius)));
    const startY = Math.max(halfTH, Math.min(vHeight - halfTH - 1, Math.round(center.y - radius)));
    const endY = Math.max(halfTH, Math.min(vHeight - halfTH - 1, Math.round(center.y + radius)));
    const searchWindowW = Math.max(tW, endX - startX + tW);
    const searchWindowH = Math.max(tH, endY - startY + tH);

    const evalAppearance = (cx: number, cy: number): { raw: number; anchor: number; motion: number } => {
      const boxLeft = cx - halfTW;
      const boxTop = cy - halfTH;
      if (boxLeft < 0 || boxTop < 0 || boxLeft + tW > vWidth || boxTop + tH > vHeight) {
        return { raw: -1, anchor: -1, motion: 0 };
      }

      let motionSum = 0;
      for (let row = 0; row < tH; row++) {
        const imgRow = boxTop + row;
        const srcRowOffset = (imgRow * vWidth + boxLeft) * 4;
        const dstRowOffset = row * tW * 4;
        candidateBuf.set(frame.data.subarray(srcRowOffset, srcRowOffset + tW * 4), dstRowOffset);

        if (prevGray) {
          const grayRowOff = imgRow * vWidth + boxLeft;
          const wRowOff = row * tW;
          for (let col = 0; col < tW; col++) {
            const idx = dstRowOffset + col * 4;
            const lum = 0.299 * candidateBuf[idx] + 0.587 * candidateBuf[idx + 1] + 0.114 * candidateBuf[idx + 2];
            motionSum += weights[wRowOff + col] * Math.abs(lum - prevGray[grayRowOff + col]);
          }
        }
      }

      const workScore = computeWeightedPatchSimilarity(workingData, candidateBuf, tW, tH, weights);
      const anchorScore = anchorData
        ? computeWeightedPatchSimilarity(anchorData, candidateBuf, tW, tH, weights)
        : workScore;

      let combined = anchorData ? 0.65 * anchorScore + 0.35 * workScore : workScore;
      if (anchorData && anchorScore < 0.25) {
        combined = Math.min(combined, anchorScore + 0.2);
      }

      // Gentle motion disambiguation helps ignore stationary grid/ruler ticks near a moving body
      const motionBonus = prevGray ? Math.min(0.035, (motionSum / 255) * 0.12) : 0;
      return { raw: combined, anchor: anchorScore, motion: motionBonus };
    };

    const scoreWithPrior = (cx: number, cy: number, evalRes: { raw: number; motion: number }) => {
      const dist = Math.hypot(cx - center.x, cy - center.y);
      const distPenalty = 0.045 * Math.min(1.2, dist / Math.max(1, radius));
      return evalRes.raw + evalRes.motion - distPenalty;
    };

    const step = radius > 40 ? 2 : 1;
    const coarseTop: Array<{ x: number; y: number; rank: number; raw: number; anchor: number }> = [];

    for (let cy = startY; cy <= endY; cy += step) {
      for (let cx = startX; cx <= endX; cx += step) {
        const res = evalAppearance(cx, cy);
        const rank = scoreWithPrior(cx, cy, res);
        if (coarseTop.length < 3 || rank > coarseTop[coarseTop.length - 1].rank) {
          coarseTop.push({ x: cx, y: cy, rank, raw: res.raw, anchor: res.anchor });
          coarseTop.sort((a, b) => b.rank - a.rank);
          if (coarseTop.length > 3) coarseTop.pop();
        }
      }
    }

    let bestRank = coarseTop.length > 0 ? coarseTop[0].rank : -1;
    let bestRaw = coarseTop.length > 0 ? coarseTop[0].raw : -1;
    let bestAnchor = coarseTop.length > 0 ? coarseTop[0].anchor : -1;
    let bestX = coarseTop.length > 0 ? coarseTop[0].x : Math.round(center.x);
    let bestY = coarseTop.length > 0 ? coarseTop[0].y : Math.round(center.y);

    if (step > 1 && coarseTop.length > 0) {
      const visited = new Set<string>();
      for (const peak of coarseTop) {
        const fineStartX = Math.max(startX, peak.x - step);
        const fineEndX = Math.min(endX, peak.x + step);
        const fineStartY = Math.max(startY, peak.y - step);
        const fineEndY = Math.min(endY, peak.y + step);

        for (let cy = fineStartY; cy <= fineEndY; cy++) {
          for (let cx = fineStartX; cx <= fineEndX; cx++) {
            const key = `${cx},${cy}`;
            if (visited.has(key)) continue;
            visited.add(key);
            const res = evalAppearance(cx, cy);
            const rank = scoreWithPrior(cx, cy, res);
            if (rank > bestRank) {
              bestRank = rank;
              bestRaw = res.raw;
              bestAnchor = res.anchor;
              bestX = cx;
              bestY = cy;
            }
          }
        }
      }
    }

    return {
      bestX,
      bestY,
      bestRaw,
      bestAnchor,
      bestRank,
      evalAppearance,
      searchWindow: {
        x: startX - halfTW,
        y: startY - halfTH,
        width: searchWindowW,
        height: searchWindowH,
      },
    };
  };

  // Pass 1: Search around predicted next center
  let pass = runWindowSearch(predictedCenter, searchRadius);

  // Pass 2: Bounce / Collision recovery — if prediction shifted away from `lastCenter`
  // and Pass 1 score dropped below high confidence, check around `lastCenter` as well
  const minConfident = Math.max(config.threshold + 0.08, 0.68);
  if (
    lastCenter &&
    Math.hypot(predictedCenter.x - lastCenter.x, predictedCenter.y - lastCenter.y) > 6 &&
    pass.bestRaw < minConfident
  ) {
    const fallbackPass = runWindowSearch(lastCenter, Math.max(45, searchRadius));
    if (fallbackPass.bestRaw > pass.bestRaw + 0.02) {
      pass = fallbackPass;
    }
  }

  const { bestX, bestY, bestRaw, bestAnchor, evalAppearance, searchWindow } = pass;

  // Sub-pixel 2D parabolic interpolation around best integer peak
  let subPixelX = bestX;
  let subPixelY = bestY;
  if (bestRaw > 0.35) {
    const s0 = bestRaw;
    const sLeft = evalAppearance(bestX - 1, bestY).raw;
    const sRight = evalAppearance(bestX + 1, bestY).raw;
    const sUp = evalAppearance(bestX, bestY - 1).raw;
    const sDown = evalAppearance(bestX, bestY + 1).raw;

    const denomX = 2 * (sLeft - 2 * s0 + sRight);
    let dx = 0;
    if (Math.abs(denomX) > 1e-4) {
      dx = Math.max(-0.5, Math.min(0.5, (sLeft - sRight) / denomX));
    }

    const denomY = 2 * (sUp - 2 * s0 + sDown);
    let dy = 0;
    if (Math.abs(denomY) > 1e-4) {
      dy = Math.max(-0.5, Math.min(0.5, (sUp - sDown) / denomY));
    }

    subPixelX = Number((bestX + dx).toFixed(2));
    subPixelY = Number((bestY + dy).toFixed(2));
  }

  // Update frame gray history on valid matches
  const isFound = bestRaw >= config.threshold;
  if (isFound) {
    template.prevFrameGray = extractFrameGray(frame.data, vWidth, vHeight);
    template.prevFrameWidth = vWidth;
    template.prevFrameHeight = vHeight;
  }

  // Drift-protected adaptation: ONLY adapt working imageData when both working AND immutable anchor agree strongly
  if (bestRaw >= 0.74 && bestAnchor >= 0.62 && config.evolutionRate > 0) {
    const boxLeft = bestX - halfTW;
    const boxTop = bestY - halfTH;
    if (boxLeft >= 0 && boxTop >= 0 && boxLeft + tW <= vWidth && boxTop + tH <= vHeight) {
      const alpha = Math.min(0.08, config.evolutionRate);
      for (let row = 0; row < tH; row++) {
        const srcRowOffset = ((boxTop + row) * vWidth + boxLeft) * 4;
        const dstRowOffset = row * tW * 4;
        for (let col = 0; col < tW * 4; col++) {
          workingData[dstRowOffset + col] = Math.round(
            (1 - alpha) * workingData[dstRowOffset + col] + alpha * frame.data[srcRowOffset + col]
          );
        }
      }
    }
  }

  return {
    found: isFound,
    bestPoint: { x: subPixelX, y: subPixelY },
    score: Math.max(0, Number(bestRaw.toFixed(3))),
    searchWindow,
  };
}

/**
 * Searches the current HTMLVideoElement frame for `template` near `predictedCenter`.
 */
export function matchTemplate(
  video: HTMLVideoElement,
  template: AutotrackTemplate,
  predictedCenter: Point2D,
  config: AutotrackConfig,
  lastCenter?: Point2D
): AutotrackMatchResult {
  const vWidth = video.videoWidth || 960;
  const vHeight = video.videoHeight || 540;
  const ctx = getOffscreenCanvas(vWidth, vHeight);

  const failResult: AutotrackMatchResult = {
    found: false,
    bestPoint: predictedCenter,
    score: 0,
    searchWindow: {
      x: predictedCenter.x - config.searchRadius,
      y: predictedCenter.y - config.searchRadius,
      width: config.searchRadius * 2,
      height: config.searchRadius * 2,
    },
  };

  if (!ctx) return failResult;

  try {
    ctx.drawImage(video, 0, 0, vWidth, vHeight);
  } catch {
    return failResult;
  }

  const frameImage = ctx.getImageData(0, 0, vWidth, vHeight);
  return matchTemplatePixels(
    { data: frameImage.data, width: vWidth, height: vHeight },
    template,
    predictedCenter,
    config,
    lastCenter
  );
}
