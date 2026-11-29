/**
 * Pure frame-indexing and timestamp helpers that bridge physical experiment FPS
 * (used for kinematics derivatives) and encoded container stream FPS (used for HTMLVideoElement seeking).
 */

/** Maximum valid integer frame index inside an HTMLVideoElement of given duration and container streamFps. */
export function getMaxStreamFrame(videoDuration: number, streamFps: number): number {
  const safeStreamFps = Math.max(1, streamFps);
  if (!Number.isFinite(videoDuration) || videoDuration <= 0) {
    return 100000;
  }
  return Math.max(0, Math.floor(videoDuration * safeStreamFps - 0.0001));
}

/**
 * Computes a seek timestamp sitting slightly inside frame `frame`'s presentation window (+0.15 frame)
 * so Chromium/H.264 demuxers never truncate down to `frame - 1`.
 */
export function frameToVideoSeekTime(
  frame: number,
  streamFps: number,
  videoDuration: number
): number {
  const safeFrame = Math.max(0, Math.round(frame));
  if (safeFrame === 0) return 0;
  const safeStreamFps = Math.max(1, streamFps);
  const rawSeek = (safeFrame + 0.15) / safeStreamFps;
  if (Number.isFinite(videoDuration) && videoDuration > 0) {
    return Math.min(Math.max(0, videoDuration - 0.0005), rawSeek);
  }
  return rawSeek;
}

/** Converts an integer frame index to physical experiment time in seconds. */
export function frameToPhysicsTime(frame: number, physicsFps: number): number {
  const safeFps = Math.max(1, physicsFps);
  return Number((Math.max(0, frame) / safeFps).toFixed(5));
}

/** Maps a video element playback timestamp (seconds) back to an integer frame index. */
export function videoTimeToFrame(videoTime: number, streamFps: number): number {
  const safeStreamFps = Math.max(1, streamFps);
  return Math.max(0, Math.floor(Math.max(0, videoTime) * safeStreamFps + 0.35));
}

/** Advances or rewinds an authoritative integer frame index without overshooting video bounds. */
export function computeSteppedFrame(
  currentFrame: number,
  delta: number,
  videoDuration: number,
  streamFps: number
): number {
  const maxFrame = getMaxStreamFrame(videoDuration, streamFps);
  return Math.max(0, Math.min(maxFrame, Math.round(currentFrame) + delta));
}
