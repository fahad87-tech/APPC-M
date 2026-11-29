import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Download,
  FileUp,
  Gauge,
  Maximize2,
  MousePointer2,
  Play,
  RotateCcw,
  Ruler,
  SquareDashed,
  StepBack,
  StepForward,
  Target,
  Triangle,
  Upload,
  X,
} from 'lucide-react';
import { NotebookCard, PhysicsExperimentSample, Point2D } from '../../types/physics';
import { computeSteppedFrame, frameToVideoSeekTime } from '../../utils/frameTiming';

type LabTool = 'select' | 'ruler' | 'distance' | 'angle' | 'roi';
type FitType = 'none' | 'linear' | 'exponential';

interface MeasurementRow {
  id: string;
  time: number;
  value: number;
  unit: string;
  label: string;
}

interface VideoLabWorkspaceProps {
  sample: PhysicsExperimentSample;
  videoUrl: string;
  fps: number;
  onUploadVideo: (file: File) => void;
  onAddToNotebook?: (card: Omit<NotebookCard, 'id' | 'timestamp'>) => void;
}

const TOOL_LABELS: Record<LabTool, string> = {
  select: 'Select',
  ruler: 'Calibrate',
  distance: 'Distance',
  angle: 'Angle',
  roi: 'ROI intensity',
};

const distance = (a: Point2D, b: Point2D) => Math.hypot(b.x - a.x, b.y - a.y);

const linearFit = (rows: MeasurementRow[]) => {
  if (rows.length < 2) return null;
  const xs = rows.map((row) => row.time);
  const ys = rows.map((row) => row.value);
  const meanX = xs.reduce((sum, x) => sum + x, 0) / xs.length;
  const meanY = ys.reduce((sum, y) => sum + y, 0) / ys.length;
  const denominator = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  if (!denominator) return null;
  const slope = xs.reduce((sum, x, index) => sum + (x - meanX) * (ys[index] - meanY), 0) / denominator;
  const intercept = meanY - slope * meanX;
  const ssTot = ys.reduce((sum, y) => sum + (y - meanY) ** 2, 0);
  const ssRes = ys.reduce((sum, y, index) => sum + (y - (slope * xs[index] + intercept)) ** 2, 0);
  return { slope, intercept, rSquared: ssTot ? 1 - ssRes / ssTot : 1 };
};

export const VideoLabWorkspace: React.FC<VideoLabWorkspaceProps> = ({
  sample,
  videoUrl,
  fps,
  onUploadVideo,
  onAddToNotebook,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const analysisRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioAnimationRef = useRef<number | null>(null);

  const [tool, setTool] = useState<LabTool>('select');
  const [points, setPoints] = useState<Point2D[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [referenceLength, setReferenceLength] = useState('1');
  const [referenceUnit, setReferenceUnit] = useState('m');
  const [pixelsPerUnit, setPixelsPerUnit] = useState<number | null>(null);
  const [rows, setRows] = useState<MeasurementRow[]>([]);
  const [manualLabel, setManualLabel] = useState('');
  const [manualValue, setManualValue] = useState('');
  const [manualUnit, setManualUnit] = useState('V');
  const [fitType, setFitType] = useState<FitType>('linear');
  const [audioRunning, setAudioRunning] = useState(false);
  const [audioFrequency, setAudioFrequency] = useState(0);
  const [audioAmplitude, setAudioAmplitude] = useState(0);
  const [status, setStatus] = useState('Choose a tool, step through the video, and record measurements.');

  const isAudioLab = sample.measurementMethod === 'audio' || sample.topicTags?.includes('Sound waves');
  const isMeterLab = sample.measurementMethod === 'meter' || sample.measurementMethod === 'mixed';

  const redrawOverlay = () => {
    const canvas = overlayRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = Math.max(3, width / 480);
    ctx.strokeStyle = '#f59e0b';
    ctx.fillStyle = '#f59e0b';
    ctx.font = `${Math.max(16, width / 55)}px sans-serif`;

    points.forEach((point) => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(6, width / 100), 0, Math.PI * 2);
      ctx.fill();
    });
    if (points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.stroke();
    }
    if (tool === 'roi' && points.length === 2) {
      const x = Math.min(points[0].x, points[1].x);
      const y = Math.min(points[0].y, points[1].y);
      const w = Math.abs(points[1].x - points[0].x);
      const h = Math.abs(points[1].y - points[0].y);
      ctx.strokeStyle = '#22c55e';
      ctx.strokeRect(x, y, w, h);
    }
  };

  useEffect(() => {
    redrawOverlay();
  }, [points, tool, videoUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onTime = () => setCurrentTime(video.currentTime);
    const onMetadata = () => {
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      redrawOverlay();
    };
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('loadedmetadata', onMetadata);
    return () => {
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('loadedmetadata', onMetadata);
    };
  }, [videoUrl]);

  useEffect(() => () => {
    if (audioAnimationRef.current) cancelAnimationFrame(audioAnimationRef.current);
    audioContextRef.current?.close();
  }, []);

  const stepFrame = (direction: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const effectiveDur = duration || video.duration || 0;
    const safeFps = Math.max(1, fps);
    const curFrame = Math.floor(Math.max(0, video.currentTime) * safeFps + 0.35);
    const nextFrame = computeSteppedFrame(curFrame, direction, effectiveDur, safeFps);
    const seekTime = frameToVideoSeekTime(nextFrame, safeFps, effectiveDur);
    video.currentTime = seekTime;
    setCurrentTime(seekTime);
  };

  const getCanvasPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const canvas = overlayRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const addMeasurement = (value: number, unit: string, label: string) => {
    if (!Number.isFinite(value)) return;
    const row = { id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: currentTime, value, unit, label };
    setRows((previous) => [...previous, row]);
    setStatus(`${label}: ${value.toFixed(3)} ${unit} recorded at ${currentTime.toFixed(3)} s.`);
  };

  const sampleRoi = (roi: Point2D[]) => {
    const video = videoRef.current;
    const canvas = analysisRef.current;
    if (!video || !canvas || roi.length !== 2) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const x = Math.max(0, Math.min(roi[0].x, roi[1].x));
    const y = Math.max(0, Math.min(roi[0].y, roi[1].y));
    const w = Math.min(width - x, Math.abs(roi[1].x - roi[0].x));
    const h = Math.min(height - y, Math.abs(roi[1].y - roi[0].y));
    if (w < 1 || h < 1) return;
    const data = ctx.getImageData(x, y, w, h).data;
    let total = 0;
    for (let index = 0; index < data.length; index += 4) {
      total += (data[index] + data[index + 1] + data[index + 2]) / 3;
    }
    const brightness = total / (data.length / 4);
    addMeasurement(brightness, 'gray level', 'ROI brightness');
  };

  const handleCanvasPointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'select') return;
    const point = getCanvasPoint(event);
    const nextPoints = [...points, point];
    const neededPoints = tool === 'angle' ? 3 : 2;
    if (nextPoints.length < neededPoints) {
      setPoints(nextPoints);
      return;
    }

    if (tool === 'ruler') {
      const px = distance(nextPoints[0], nextPoints[1]);
      const real = Number(referenceLength);
      if (px > 0 && real > 0) {
        setPixelsPerUnit(px / real);
        setStatus(`Calibration set: ${px.toFixed(1)} pixels = ${real} ${referenceUnit}.`);
      }
    } else if (tool === 'distance') {
      const px = distance(nextPoints[0], nextPoints[1]);
      const value = pixelsPerUnit ? px / pixelsPerUnit : px;
      addMeasurement(value, pixelsPerUnit ? referenceUnit : 'px', 'Distance');
    } else if (tool === 'angle') {
      const a = nextPoints[0];
      const vertex = nextPoints[1];
      const c = nextPoints[2];
      const ab = Math.atan2(a.y - vertex.y, a.x - vertex.x);
      const cb = Math.atan2(c.y - vertex.y, c.x - vertex.x);
      let angle = Math.abs(((cb - ab) * 180) / Math.PI);
      if (angle > 180) angle = 360 - angle;
      addMeasurement(angle, 'deg', 'Angle');
    } else if (tool === 'roi') {
      sampleRoi(nextPoints);
    }
    setPoints([]);
  };

  const startAudioAnalysis = async () => {
    const video = videoRef.current;
    if (!video || !videoUrl) {
      setStatus('Load a licensed video before analyzing its audio track.');
      return;
    }
    try {
      const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) throw new Error('Web Audio is unavailable');
      const context = audioContextRef.current || new AudioContextCtor();
      audioContextRef.current = context;
      const analyser = analyserRef.current || context.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0.15;
      if (!audioSourceRef.current) {
        audioSourceRef.current = context.createMediaElementSource(video);
        audioSourceRef.current.connect(analyser);
        analyser.connect(context.destination);
      }
      await context.resume();
      setAudioRunning(true);
      const bins = new Float32Array(analyser.frequencyBinCount);
      const update = () => {
        analyser.getFloatFrequencyData(bins);
        let peakIndex = 0;
        let peakValue = -Infinity;
        for (let index = 2; index < bins.length; index += 1) {
          if (bins[index] > peakValue) {
            peakValue = bins[index];
            peakIndex = index;
          }
        }
        const frequency = (peakIndex * context.sampleRate) / analyser.fftSize;
        setAudioFrequency(Number.isFinite(frequency) ? frequency : 0);
        setAudioAmplitude(Math.max(0, Math.min(100, (peakValue + 100) * 2)));
        audioAnimationRef.current = requestAnimationFrame(update);
      };
      if (audioAnimationRef.current) cancelAnimationFrame(audioAnimationRef.current);
      audioAnimationRef.current = requestAnimationFrame(update);
    } catch {
      setStatus('This browser could not decode the video audio track. Use manual frequency entries instead.');
      setAudioRunning(false);
    }
  };

  const stopAudioAnalysis = () => {
    if (audioAnimationRef.current) cancelAnimationFrame(audioAnimationRef.current);
    audioAnimationRef.current = null;
    setAudioRunning(false);
  };

  const captureFrame = () => {
    const video = videoRef.current;
    const overlay = overlayRef.current;
    if (!video || !overlay) return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.drawImage(overlay, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  };

  const addFrameToNotebook = () => {
    const imageUrl = captureFrame();
    onAddToNotebook?.({
      type: 'snapshot',
      title: `${sample.title} frame at ${currentTime.toFixed(2)} s`,
      content: `${rows.length} measurements recorded. ${status}`,
      imageUrl,
      dataSnippet: {
        Experiment: sample.title,
        Time: `${currentTime.toFixed(3)} s`,
        Measurements: rows.length,
        Tool: TOOL_LABELS[tool],
      },
    });
    setStatus('Frame evidence added to the lab notebook.');
  };

  const addGraphToNotebook = () => {
    onAddToNotebook?.({
      type: 'graph',
      title: `${sample.title} measurement table`,
      content: `Video-lab measurements with ${fitType} fit. ${rows.length} rows.`,
      dataSnippet: Object.fromEntries(rows.map((row, index) => [`${row.label} ${index + 1}`, `${row.value} ${row.unit} at ${row.time.toFixed(3)} s`])),
    });
    setStatus('Measurement table added to the lab notebook.');
  };

  const exportCsv = () => {
    const header = 'Time (s),Label,Value,Unit\n';
    const body = rows.map((row) => `${row.time},${JSON.stringify(row.label)},${row.value},${row.unit}`).join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${sample.id}-video-lab.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const fit = useMemo(() => (fitType === 'linear' ? linearFit(rows) : null), [fitType, rows]);
  const maxValue = Math.max(1, ...rows.map((row) => row.value));
  const graphPoints = rows
    .map((row, index) => `${16 + (index / Math.max(1, rows.length - 1)) * 360},${164 - (row.value / maxValue) * 138}`)
    .join(' ');

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-100 text-slate-800">
      <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-emerald-600" />
            <h2 className="font-extrabold text-sm truncate">{sample.title}</h2>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
              Honors Video Lab
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {videoUrl ? 'Real video loaded.' : 'Upload a qualifying real recording to begin measurements.'}
            {' '}Worksheet: {sample.labTemplateIds?.[0] || 'Honors lab'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUploadVideo(file);
              event.currentTarget.value = '';
            }}
          />
          <button onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700" title="Load a real video you have permission to use">
            <Upload className="w-3.5 h-3.5" /> Load licensed video
          </button>
          <button onClick={addFrameToNotebook} className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200" title="Add current frame to notebook">
            <Camera className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-3 grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.75fr)] gap-3">
        <section className="min-w-0 flex flex-col gap-3">
          <div className="relative bg-slate-950 rounded-xl overflow-hidden border border-slate-300 min-h-[280px] flex items-center justify-center">
            {videoUrl ? (
              <>
                <video
                  ref={videoRef}
                  src={videoUrl}
                  className="w-full max-h-[62vh] object-contain"
                  playsInline
                  controls
                  onLoadedMetadata={redrawOverlay}
                  onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
                />
                <canvas
                  ref={overlayRef}
                  className="absolute inset-0 w-full h-full object-contain cursor-crosshair"
                  onPointerDown={handleCanvasPointer}
                />
                <canvas ref={analysisRef} className="hidden" />
              </>
            ) : (
              <div className="text-center text-slate-300 p-10 max-w-lg">
                <FileUp className="w-12 h-12 mx-auto mb-3 text-blue-400" />
                <p className="font-bold text-lg">This lab needs a real recording</p>
                <p className="text-sm text-slate-400 mt-2">
                  No reusable Honors video is bundled for <span className="text-slate-200 font-semibold">{sample.title}</span> yet.
                  Load a real file you have permission to use and FizziQ will measure it here.
                </p>
                {sample.assetPath && (
                  <p className="text-[11px] text-slate-500 mt-2 font-mono break-all">
                    Expected packaged path: {sample.assetPath}
                  </p>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 mt-5 px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
                >
                  <Upload className="w-4 h-4" /> Choose real video
                </button>
                <p className="text-[11px] text-slate-500 mt-3">Accepted by the browser: MP4, WebM, or another video format your browser can decode.</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-xl p-2">
            <button onClick={() => stepFrame(-1)} disabled={!videoUrl} className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-40" title="Previous frame"><StepBack className="w-4 h-4" /></button>
            <button onClick={() => videoRef.current?.play()} disabled={!videoUrl} className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-40" title="Play video"><Play className="w-4 h-4" /></button>
            <button onClick={() => videoRef.current?.pause()} disabled={!videoUrl} className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-40" title="Pause video"><X className="w-4 h-4" /></button>
            <button onClick={() => stepFrame(1)} disabled={!videoUrl} className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-40" title="Next frame"><StepForward className="w-4 h-4" /></button>
            <span className="text-xs font-mono text-blue-700 min-w-[130px]">t = {currentTime.toFixed(3)} s · frame {Math.round(currentTime * fps)}</span>
            <input type="range" min="0" max={duration || 1} step="0.001" value={Math.min(currentTime, duration || 1)} onChange={(event) => { const value = Number(event.target.value); if (videoRef.current) videoRef.current.currentTime = value; setCurrentTime(value); }} className="flex-1 min-w-[130px]" disabled={!videoUrl} />
            <span className="text-[11px] text-slate-500">{duration.toFixed(2)} s</span>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
            {([
              ['select', MousePointer2],
              ['ruler', Ruler],
              ['distance', Maximize2],
              ['angle', Triangle],
              ['roi', SquareDashed],
            ] as const).map(([value, Icon]) => (
              <button key={value} onClick={() => { setTool(value); setPoints([]); }} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold ${tool === value ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`} title={TOOL_LABELS[value]}>
                <Icon className="w-3.5 h-3.5" /> {TOOL_LABELS[value]}
              </button>
            ))}
            <button onClick={() => setPoints([])} className="p-1.5 rounded-lg hover:bg-slate-100 ml-auto" title="Clear current measurement marks"><RotateCcw className="w-4 h-4" /></button>
          </div>
        </section>

        <aside className="min-w-0 flex flex-col gap-3">
          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide">Calibration & readings</h3>
              <Target className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-slate-500">Reference length<input value={referenceLength} onChange={(event) => setReferenceLength(event.target.value)} className="mt-1 w-full border border-slate-200 rounded px-2 py-1.5 text-xs" inputMode="decimal" /></label>
              <label className="text-[11px] text-slate-500">Unit<select value={referenceUnit} onChange={(event) => setReferenceUnit(event.target.value)} className="mt-1 w-full border border-slate-200 rounded px-2 py-1.5 text-xs"><option>m</option><option>cm</option><option>mm</option><option>deg</option></select></label>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">{pixelsPerUnit ? `${pixelsPerUnit.toFixed(2)} px/${referenceUnit}` : 'Choose Calibrate, then click the two ends of a known reference.'}</p>
          </section>

          {isAudioLab && (
            <section className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wide">Video audio analysis</h3>
                <Activity className="w-4 h-4 text-amber-600" />
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <div className="rounded-lg bg-slate-50 p-2"><div className="text-[10px] text-slate-500">Dominant frequency</div><div className="font-mono font-bold text-blue-700">{audioFrequency.toFixed(1)} Hz</div></div>
                <div className="rounded-lg bg-slate-50 p-2"><div className="text-[10px] text-slate-500">Relative amplitude</div><div className="font-mono font-bold text-blue-700">{audioAmplitude.toFixed(1)}%</div></div>
              </div>
              <div className="flex gap-2 mt-2">
                <button onClick={audioRunning ? stopAudioAnalysis : startAudioAnalysis} className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${audioRunning ? 'bg-amber-100 text-amber-800' : 'bg-amber-500 text-white hover:bg-amber-600'}`}><Activity className="w-3.5 h-3.5 inline mr-1" />{audioRunning ? 'Stop analysis' : 'Analyze video audio'}</button>
                <button onClick={() => addMeasurement(audioFrequency, 'Hz', 'Video audio frequency')} disabled={!audioFrequency} className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40" title="Record current frequency"><Gauge className="w-4 h-4" /></button>
              </div>
            </section>
          )}

          <section className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide">Manual instrument reading</h3>
              <span className="text-[10px] text-slate-400">{isMeterLab ? 'Meter lab' : 'Observation lab'}</span>
            </div>
            <div className="grid grid-cols-[1fr_90px_70px] gap-2">
              <input value={manualLabel} onChange={(event) => setManualLabel(event.target.value)} placeholder="Voltage, current, angle..." className="border border-slate-200 rounded px-2 py-1.5 text-xs" />
              <input value={manualValue} onChange={(event) => setManualValue(event.target.value)} placeholder="Value" className="border border-slate-200 rounded px-2 py-1.5 text-xs" inputMode="decimal" />
              <input value={manualUnit} onChange={(event) => setManualUnit(event.target.value)} placeholder="Unit" className="border border-slate-200 rounded px-2 py-1.5 text-xs" />
            </div>
            <button onClick={() => { const value = Number(manualValue); if (manualLabel && Number.isFinite(value)) { addMeasurement(value, manualUnit, manualLabel); setManualValue(''); } }} className="mt-2 w-full py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-700">Add timestamped reading</button>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-3 flex-1 min-h-[250px]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide">Measurements ({rows.length})</h3>
              <div className="flex items-center gap-1">
                <select value={fitType} onChange={(event) => setFitType(event.target.value as FitType)} className="border border-slate-200 rounded px-1.5 py-1 text-[11px]"><option value="linear">Linear fit</option><option value="exponential">Exponential fit</option><option value="none">No fit</option></select>
                <button onClick={exportCsv} disabled={!rows.length} className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-40" title="Export measurement CSV"><Download className="w-4 h-4" /></button>
                <button onClick={addGraphToNotebook} disabled={!rows.length} className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-40" title="Add table to notebook"><Camera className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="h-32 border border-slate-100 rounded-lg bg-slate-50 mb-2 overflow-hidden">
              {rows.length > 0 ? <svg viewBox="0 0 392 180" className="w-full h-full"><line x1="16" y1="164" x2="376" y2="164" stroke="#94a3b8" /><line x1="16" y1="12" x2="16" y2="164" stroke="#94a3b8" /><polyline points={graphPoints} fill="none" stroke="#059669" strokeWidth="3" />{rows.map((row, index) => <circle key={row.id} cx={16 + (index / Math.max(1, rows.length - 1)) * 360} cy={164 - (row.value / maxValue) * 138} r="3.5" fill="#2563eb" />)}</svg> : <div className="h-full flex items-center justify-center text-[11px] text-slate-400">Add measurements to plot the lab data.</div>}
            </div>
            {fit && <p className="text-[11px] text-slate-600 mb-2">y = {fit.slope.toFixed(4)}t + {fit.intercept.toFixed(4)} · R² = {fit.rSquared.toFixed(4)}</p>}
            <div className="max-h-40 overflow-auto border border-slate-100 rounded-lg">
              <table className="w-full text-[11px]"><thead className="sticky top-0 bg-slate-100 text-slate-500"><tr><th className="text-left px-2 py-1">t (s)</th><th className="text-left px-2 py-1">Label</th><th className="text-right px-2 py-1">Value</th><th className="text-left px-2 py-1">Unit</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-t border-slate-100"><td className="px-2 py-1 font-mono">{row.time.toFixed(3)}</td><td className="px-2 py-1">{row.label}</td><td className="px-2 py-1 text-right font-mono">{row.value.toFixed(3)}</td><td className="px-2 py-1">{row.unit}</td></tr>)}</tbody></table>
            </div>
          </section>
        </aside>
      </div>
      <div className="px-4 py-2 border-t border-slate-200 bg-white text-[11px] text-slate-500 truncate">{status}</div>
    </div>
  );
};
