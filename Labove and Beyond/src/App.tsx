import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Navbar } from './components/Navbar';
import { VideoTracker } from './components/Tracker/VideoTracker';
import { TrackerControls } from './components/Tracker/TrackerControls';
import { KinematicsGraph } from './components/Graphs/KinematicsGraph';
import { DataTable } from './components/Table/DataTable';
import { WebcamRecorder } from './components/Modals/WebcamRecorder';
import { HelpGuide } from './components/Modals/HelpGuide';
import { AutotrackModal } from './components/Tracker/AutotrackModal';
import { SoundStudio } from './components/Sound/SoundStudio';
import { LabNotebook } from './components/Notebook/LabNotebook';
import { PhysicsSuite } from './components/PhysicsSuites/PhysicsSuite';
import { VideoLibraryModal } from './components/Modals/VideoLibraryModal';
import { VideoLabWorkspace } from './components/VideoLab/VideoLabWorkspace';
import { StroboscopeModal } from './components/Tracker/StroboscopeModal';
import {
  ActiveTool,
  AutotrackConfig,
  AutotrackMatchResult,
  AutotrackTemplate,
  CalibrationScale,
  CoordinateOrigin,
  LabNotebookState,
  NotebookCard,
  Point2D,
  TrackSeries,
  VectorDisplayOptions,
  VideoTrimRange,
  ViewMode,
} from './types/physics';
import { computeCenterOfMass, computeKinematics } from './utils/kinematics';
import { ALL_LOCAL_EXPERIMENT_VIDEOS, REAL_EXPERIMENT_VIDEOS, resolveMediaUrl } from './utils/videoLibrary';
import { extractTemplate, matchTemplate, seekVideoFrame } from './utils/autotracker';
import {
  computeSteppedFrame,
  frameToPhysicsTime,
  frameToVideoSeekTime,
  getMaxStreamFrame,
  videoTimeToFrame,
} from './utils/frameTiming';
import { exportToCsv, exportToExcel, exportToJson } from './utils/exportUtils';
import { getLabTemplateForSample, LAB_WORKSHEET_TEMPLATES } from './data/labTemplates';
import { renderOffscreenGraphSnapshot } from './utils/notebookGraphCapture';
import { Play, Pause, ChevronLeft, ChevronRight, X, Sparkles, GripHorizontal, BookOpen } from 'lucide-react';

const DEFAULT_NOTEBOOK_TEMPLATE = getLabTemplateForSample('fizziq-parabola');

const INITIAL_NOTEBOOK: LabNotebookState = {
  title: DEFAULT_NOTEBOOK_TEMPLATE.title,
  author: 'Physics Student',
  courseName: DEFAULT_NOTEBOOK_TEMPLATE.course,
  date: new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }),
  description: DEFAULT_NOTEBOOK_TEMPLATE.theorySummary,
  activeLabId: DEFAULT_NOTEBOOK_TEMPLATE.id,
  cards: [],
};

const INITIAL_SCALE: CalibrationScale = {
  p1: { x: 140, y: 963 },
  p2: { x: 140, y: 478 },
  distanceInMeters: 1.0,
  isCalibrated: true,
  unit: 'm',
};

const INITIAL_ORIGIN: CoordinateOrigin = {
  origin: { x: 140, y: 963 },
  rotationDeg: 0,
  invertY: true,
};

const INITIAL_SERIES: TrackSeries[] = [
  {
    id: 'series-1',
    name: 'Object 1',
    color: '#2563eb', // FizziQ royal blue
    points: [],
    mass: 0.15,
    visible: true,
  },
];

const INITIAL_AUTOTRACK_CONFIG: AutotrackConfig = {
  templateSize: 24,
  searchRadius: 80,
  threshold: 0.58,
  autoAdvance: true,
  evolutionRate: 0.06,
};

const INITIAL_VECTOR_OPTIONS: VectorDisplayOptions = {
  showVelocity: true,
  showAcceleration: false,
  showForce: false,
  showCenterOfMass: true,
  showStrobe: true,
  showPolar: false,
  vectorScale: 1.0,
  showDataMarkers: true,
  showAccelerationLines: false,
};

export const App: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pipVideoRef = useRef<HTMLVideoElement>(null);

  // State
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [activeTool, setActiveTool] = useState<ActiveTool>('track');
  const [scale, setScale] = useState<CalibrationScale>(INITIAL_SCALE);
  const [origin, setOrigin] = useState<CoordinateOrigin>(INITIAL_ORIGIN);
  const [seriesList, setSeriesList] = useState<TrackSeries[]>(INITIAL_SERIES);
  const [activeSeriesId, setActiveSeriesId] = useState<string>('series-1');

  // Video state (default to real FizziQ parabolic motion video)
  const [videoUrl, setVideoUrl] = useState<string>('/videos/fizziq_parabole.mp4');
  const [activeSampleId, setActiveSampleId] = useState<string | null>('fizziq-parabola');

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [videoDuration, setVideoDuration] = useState<number>(2.5);
  const [fps, setFps] = useState<number>(30);
  const [streamFps, setStreamFps] = useState<number>(30);
  const [advanceStep, setAdvanceStep] = useState<number>(1);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [trimRange, setTrimRange] = useState<VideoTrimRange>({
    startFrame: 0,
    endFrame: 100,
    startTime: 0,
    endTime: 10,
    isTrimmed: false,
  });
  const [hoveredPointTime, setHoveredPointTime] = useState<number | null>(null);

  const currentFrameRef = useRef<number>(0);
  const videoDurationRef = useRef<number>(2.5);
  const fpsRef = useRef<number>(30);
  const streamFpsRef = useRef<number>(30);
  const manualSeekLockUntilRef = useRef<number>(0);
  const activeSeriesIdRef = useRef<string>('series-1');
  const scaleRef = useRef<CalibrationScale>(INITIAL_SCALE);
  const originRef = useRef<CoordinateOrigin>(INITIAL_ORIGIN);

  const [vectorOptions, setVectorOptions] = useState<VectorDisplayOptions>(INITIAL_VECTOR_OPTIONS);
  const [showPip, setShowPip] = useState<boolean>(true);
  const [pipPosition, setPipPosition] = useState<{ x: number; y: number } | null>(null);
  const [isPipDragging, setIsPipDragging] = useState<boolean>(false);
  const [pipDragOffset, setPipDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isWebcamOpen, setIsWebcamOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isVideoLibraryOpen, setIsVideoLibraryOpen] = useState<boolean>(false);
  const [isStroboscopeOpen, setIsStroboscopeOpen] = useState<boolean>(false);
  const [notebookState, setNotebookState] = useState<LabNotebookState>(INITIAL_NOTEBOOK);
  const [notebookToast, setNotebookToast] = useState<string | null>(null);
  const notebookToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Autotracker state
  const [isAutotrackOpen, setIsAutotrackOpen] = useState<boolean>(false);
  const [autotrackConfig, setAutotrackConfig] = useState<AutotrackConfig>(INITIAL_AUTOTRACK_CONFIG);
  const [autotrackTemplate, setAutotrackTemplate] = useState<AutotrackTemplate | null>(null);
  const [lastMatchResult, setLastMatchResult] = useState<AutotrackMatchResult | null>(null);
  const [isSelectingAutotrackFeature, setIsSelectingAutotrackFeature] = useState<boolean>(false);
  const [isAutotracking, setIsAutotracking] = useState<boolean>(false);
  const [autotrackStatus, setAutotrackStatus] = useState<string>('Click target object on video to start');
  const autotrackLoopRef = useRef<boolean>(false);
  const seriesListRef = useRef<TrackSeries[]>(seriesList);
  const lastMatchResultRef = useRef<AutotrackMatchResult | null>(lastMatchResult);
  const autotrackTemplateRef = useRef<AutotrackTemplate | null>(autotrackTemplate);
  const autotrackConfigRef = useRef<AutotrackConfig>(autotrackConfig);
  const trimRangeRef = useRef<VideoTrimRange>(trimRange);
  const autotrackVelocityRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  useEffect(() => {
    seriesListRef.current = seriesList;
  }, [seriesList]);

  useEffect(() => {
    lastMatchResultRef.current = lastMatchResult;
  }, [lastMatchResult]);

  useEffect(() => {
    autotrackTemplateRef.current = autotrackTemplate;
  }, [autotrackTemplate]);

  useEffect(() => {
    autotrackConfigRef.current = autotrackConfig;
  }, [autotrackConfig]);

  useEffect(() => {
    trimRangeRef.current = trimRange;
  }, [trimRange]);

  useEffect(() => {
    fpsRef.current = fps;
  }, [fps]);

  useEffect(() => {
    streamFpsRef.current = streamFps;
  }, [streamFps]);

  useEffect(() => {
    activeSeriesIdRef.current = activeSeriesId;
  }, [activeSeriesId]);

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    originRef.current = origin;
  }, [origin]);

  const effectiveStreamFps = streamFps > 0 ? streamFps : fps;
  const duration = videoDuration * (effectiveStreamFps / Math.max(1, fps));

  // Seamless View Mode change
  const handleViewModeChange = (mode: ViewMode) => {
    if ('startViewTransition' in document) {
      (document as any).startViewTransition(() => {
        setViewMode(mode);
      });
    } else {
      setViewMode(mode);
    }
  };

  // Draggable PiP Video Window
  const handlePipMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const currentX = pipPosition?.x ?? (window.innerWidth - 304);
    const currentY = pipPosition?.y ?? (window.innerHeight - 260);
    setIsPipDragging(true);
    setPipDragOffset({
      x: e.clientX - currentX,
      y: e.clientY - currentY,
    });
  };

  useEffect(() => {
    if (!isPipDragging) return;
    const handleMouseMove = (e: MouseEvent) => {
      const newX = Math.max(10, Math.min(window.innerWidth - 300, e.clientX - pipDragOffset.x));
      const newY = Math.max(10, Math.min(window.innerHeight - 200, e.clientY - pipDragOffset.y));
      setPipPosition({ x: newX, y: newY });
    };
    const handleMouseUp = () => setIsPipDragging(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isPipDragging, pipDragOffset]);

  // Video time listener
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const getEffectiveStreamFps = () => (streamFpsRef.current > 0 ? streamFpsRef.current : fpsRef.current);

    const syncDuration = () => {
      if (video.duration && !isNaN(video.duration) && isFinite(video.duration) && video.duration > 0) {
        videoDurationRef.current = video.duration;
        setVideoDuration(video.duration);
        const sFps = getEffectiveStreamFps();
        const physFps = Math.max(1, fpsRef.current);
        const physDuration = video.duration * (sFps / physFps);
        setTrimRange((prev) => {
          if (!prev.isTrimmed) {
            return {
              ...prev,
              endFrame: getMaxStreamFrame(video.duration, sFps),
              endTime: physDuration,
            };
          }
          return prev;
        });
      }
    };

    const handleTimeUpdate = () => {
      // Ignore asynchronous pre-seek timeupdate events emitted right after manual stepping while paused
      if (video.paused && performance.now() < manualSeekLockUntilRef.current) {
        return;
      }
      // During autotracking, performSingleAutotrackStep owns exact frame/time updates
      if (autotrackLoopRef.current) {
        return;
      }

      const sFps = getEffectiveStreamFps();
      const physFps = Math.max(1, fpsRef.current);
      const vidDur = videoDurationRef.current || video.duration || 0;
      const frame = videoTimeToFrame(video.currentTime, sFps);
      const physTime = video.paused
        ? frameToPhysicsTime(frame, physFps)
        : video.currentTime * (sFps / physFps);

      currentFrameRef.current = frame;
      setCurrentFrame(frame);
      setCurrentTime(physTime);

      if (!video.paused && trimRangeRef.current.isTrimmed && physTime >= trimRangeRef.current.endTime) {
        video.pause();
        const startFrame = Math.max(0, Math.round(trimRangeRef.current.startTime * physFps));
        const seekTime = frameToVideoSeekTime(startFrame, sFps, vidDur);
        currentFrameRef.current = startFrame;
        manualSeekLockUntilRef.current = performance.now() + 250;
        video.currentTime = seekTime;
        setCurrentFrame(startFrame);
        setCurrentTime(frameToPhysicsTime(startFrame, physFps));
        setIsPlaying(false);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setIsAutotracking(false);
      autotrackLoopRef.current = false;
    };

    if (video.readyState >= 1) {
      syncDuration();
    }

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleEnded);
    video.addEventListener('durationchange', syncDuration);
    video.addEventListener('loadedmetadata', syncDuration);
    video.addEventListener('loadeddata', syncDuration);

    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('ended', handleEnded);
      video.removeEventListener('durationchange', syncDuration);
      video.removeEventListener('loadedmetadata', syncDuration);
      video.removeEventListener('loadeddata', syncDuration);
    };
  }, [fps, streamFps, videoUrl]);

  // Synchronize Picture-in-Picture video
  useEffect(() => {
    if (!pipVideoRef.current) return;
    const pipSeek = frameToVideoSeekTime(currentFrame, effectiveStreamFps, videoDuration);
    if (Math.abs(pipVideoRef.current.currentTime - pipSeek) > 0.04) {
      pipVideoRef.current.currentTime = pipSeek;
    }
  }, [currentFrame, effectiveStreamFps, videoDuration]);

  // Recalculate kinematics (preserving rawTime so timeOffset adjustments remain lossless)
  const recomputeAllKinematics = useCallback(
    (seriesArr: TrackSeries[], currentScale: CalibrationScale, currentOrigin: CoordinateOrigin) => {
      return seriesArr.map((s) => {
        const rawPoints = s.points.map((p) => {
          const baseTime = p.rawTime !== undefined ? p.rawTime : p.time;
          return {
            id: p.id,
            frame: p.frame,
            time: baseTime,
            rawTime: baseTime,
            px: p.px,
          };
        });
        const recomputed = computeKinematics(rawPoints, currentOrigin, currentScale, s.mass);
        return { ...s, points: recomputed };
      });
    },
    []
  );

  // Center of Mass calculation for multi-body collisions
  const centerOfMassPoints = useMemo(() => {
    return computeCenterOfMass(seriesList, origin, scale);
  }, [seriesList, origin, scale]);

  const handleUpdateScale = (newScale: CalibrationScale) => {
    setScale(newScale);
    setSeriesList((prev) => recomputeAllKinematics(prev, newScale, origin));
  };

  const handleUpdateOrigin = (newOrigin: CoordinateOrigin) => {
    setOrigin(newOrigin);
    setSeriesList((prev) => recomputeAllKinematics(prev, scale, newOrigin));
  };

  const handleToggleVector = (key: keyof VectorDisplayOptions) => {
    setVectorOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Add Point (uses refs so rapid click-and-advance never reads stale frame state)
  const handleAddPoint = (seriesId: string, px: Point2D, explicitFrame?: number, explicitTime?: number) => {
    const physFps = Math.max(1, fpsRef.current);
    const frameToUse = explicitFrame !== undefined ? explicitFrame : currentFrameRef.current;
    const timeToUse =
      explicitTime !== undefined ? explicitTime : frameToPhysicsTime(frameToUse, physFps);

    setSeriesList((prev) => {
      return prev.map((s) => {
        if (s.id !== seriesId) return s;
        const filtered = s.points.filter((pt) => pt.frame !== frameToUse);
        const newRawPoint = {
          id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          frame: frameToUse,
          time: Number(timeToUse.toFixed(4)),
          rawTime: Number(timeToUse.toFixed(4)),
          px,
        };
        const rawList = [
          ...filtered.map((p) => {
            const baseTime = p.rawTime !== undefined ? p.rawTime : p.time;
            return {
              id: p.id,
              frame: p.frame,
              time: baseTime,
              rawTime: baseTime,
              px: p.px,
            };
          }),
          newRawPoint,
        ];
        rawList.sort((a, b) => a.frame - b.frame);
        const newPoints = computeKinematics(rawList, originRef.current, scaleRef.current, s.mass);
        return { ...s, points: newPoints };
      });
    });
  };

  const handleUpdatePoint = (seriesId: string, pointId: string, px: Point2D) => {
    setSeriesList((prev) => {
      return prev.map((s) => {
        if (s.id !== seriesId) return s;
        const rawList = s.points.map((p) => (p.id === pointId ? { ...p, px } : p));
        const newPoints = computeKinematics(rawList, origin, scale, s.mass);
        return { ...s, points: newPoints };
      });
    });
  };

  const handleDeletePoint = (seriesId: string, pointId: string) => {
    setSeriesList((prev) => {
      return prev.map((s) => {
        if (s.id !== seriesId) return s;
        const rawList = s.points.filter((p) => p.id !== pointId);
        const newPoints = computeKinematics(rawList, origin, scale, s.mass);
        return { ...s, points: newPoints };
      });
    });
  };

  const handleResetPoints = () => {
    if (window.confirm('Clear all tracked points?')) {
      setSeriesList((prev) => prev.map((s) => ({ ...s, points: [] })));
      setAutotrackTemplate(null);
      setLastMatchResult(null);
    }
  };

  // Video Transport Handlers
  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
    } else {
      video.play();
      setIsPlaying(true);
    }
  };

  const handleStepFrame = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    setIsPlaying(false);
    const physFps = Math.max(1, fpsRef.current);
    const sFps = streamFpsRef.current > 0 ? streamFpsRef.current : physFps;
    const vidDur =
      video.duration && !isNaN(video.duration) && isFinite(video.duration)
        ? video.duration
        : videoDurationRef.current;

    const nextFrame = computeSteppedFrame(currentFrameRef.current, delta, vidDur, sFps);
    const nextPhysTime = frameToPhysicsTime(nextFrame, physFps);
    const seekTime = frameToVideoSeekTime(nextFrame, sFps, vidDur);

    currentFrameRef.current = nextFrame;
    manualSeekLockUntilRef.current = performance.now() + 300;
    setCurrentFrame(nextFrame);
    setCurrentTime(nextPhysTime);
    video.currentTime = seekTime;
  };

  const handleSeekTime = (time: number) => {
    const video = videoRef.current;
    if (!video) return;
    const physFps = Math.max(1, fpsRef.current);
    const sFps = streamFpsRef.current > 0 ? streamFpsRef.current : physFps;
    const vidDur =
      video.duration && !isNaN(video.duration) && isFinite(video.duration)
        ? video.duration
        : videoDurationRef.current;
    const maxFrame = getMaxStreamFrame(vidDur, sFps);
    const targetFrame = Math.max(0, Math.min(maxFrame, Math.round(Math.max(0, time) * physFps)));
    const nextPhysTime = frameToPhysicsTime(targetFrame, physFps);
    const seekTime = frameToVideoSeekTime(targetFrame, sFps, vidDur);

    currentFrameRef.current = targetFrame;
    manualSeekLockUntilRef.current = performance.now() + 300;
    setCurrentFrame(targetFrame);
    setCurrentTime(nextPhysTime);
    video.currentTime = seekTime;
  };

  const handleSeekToStart = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
    handleSeekTime(0);
  };

  const handleChangeFps = (newFps: number) => {
    const safeFps = Math.max(1, newFps);
    setFps(safeFps);
    fpsRef.current = safeFps;
    if (!activeSampleId && safeFps <= 80) {
      setStreamFps(safeFps);
      streamFpsRef.current = safeFps;
    }
    setCurrentTime(frameToPhysicsTime(currentFrameRef.current, safeFps));
    setSeriesList((prev) =>
      prev.map((s) => {
        const rawList = s.points.map((p) => {
          const updatedRawTime = frameToPhysicsTime(p.frame, safeFps);
          return {
            id: p.id,
            frame: p.frame,
            time: updatedRawTime,
            rawTime: updatedRawTime,
            px: p.px,
          };
        });
        return { ...s, points: computeKinematics(rawList, originRef.current, scaleRef.current, s.mass) };
      })
    );
  };

  // Series Management
  const handleAddSeries = () => {
    if (seriesList.length >= 3) return;
    const newId = `series-${seriesList.length + 1}`;
    const colors = ['#2563eb', '#dc2626', '#16a34a'];
    const newSeries: TrackSeries = {
      id: newId,
      name: `Object ${seriesList.length + 1}`,
      color: colors[seriesList.length % colors.length],
      points: [],
      mass: 0.15,
      visible: true,
    };
    setSeriesList((prev) => [...prev, newSeries]);
    setActiveSeriesId(newId);
  };

  const handleChangeMass = (seriesId: string, mass: number) => {
    setSeriesList((prev) => {
      const updated = prev.map((s) => (s.id === seriesId ? { ...s, mass } : s));
      return recomputeAllKinematics(updated, scale, origin);
    });
  };

  // Load Real Physics Video Experiment (Student Edition: Always clean slate with 0 points!)
  const loadExperimentVideo = (sampleId: string) => {
    const sample = ALL_LOCAL_EXPERIMENT_VIDEOS.find((s) => s.id === sampleId);
    if (!sample) return;

    const sFps = sample.streamFps ?? sample.fps;
    setActiveSampleId(sampleId);
    setVideoUrl(sample.videoUrl || '');
    setFps(sample.fps);
    fpsRef.current = sample.fps;
    setStreamFps(sFps);
    streamFpsRef.current = sFps;
    setIsPlaying(false);
    currentFrameRef.current = 0;
    setCurrentFrame(0);
    setCurrentTime(0);
    manualSeekLockUntilRef.current = 0;

    // Sync Lab Notebook with the experiment template
    const labTemplate = getLabTemplateForSample(sampleId);
    setNotebookState((prev) => ({
      ...prev,
      activeLabId: labTemplate.id,
      title: labTemplate.title,
      courseName: labTemplate.course,
      description: labTemplate.theorySummary,
    }));

    if (sample.courseTags?.includes('Honors Physics')) {
      setSeriesList((prev) => prev.map((series) => ({ ...series, points: [] })));
      setAutotrackTemplate(null);
      setLastMatchResult(null);
      setTimeout(() => handleViewModeChange('video-lab'), 0);
      return;
    }
    const mechanicsSample = sample as NonNullable<typeof sample> & {
      autoCalibrate: NonNullable<typeof sample.autoCalibrate>;
    };

    // Auto-calibrate with known real coordinates
    const newScale: CalibrationScale = {
      p1: mechanicsSample.autoCalibrate.rulerP1,
      p2: mechanicsSample.autoCalibrate.rulerP2,
      distanceInMeters: mechanicsSample.rulerRealLength,
      displayValue: mechanicsSample.rulerRealLength,
      isCalibrated: true,
      unit: 'm',
    };
    setScale(newScale);

    const newOrigin: CoordinateOrigin = {
      origin: mechanicsSample.autoCalibrate.origin,
      rotationDeg: 0,
      invertY: mechanicsSample.autoCalibrate.invertY,
    };
    setOrigin(newOrigin);

    // Setup track series with 0 points for students to track
    if (sampleId === 'tracker-collision-pucks') {
      setSeriesList([
        {
          id: 'series-1',
          name: 'Puck A (Red)',
          color: '#ef4444',
          points: [],
          mass: sample.defaultMass,
          visible: true,
        },
        {
          id: 'series-2',
          name: 'Puck B (Blue)',
          color: '#2563eb',
          points: [],
          mass: sample.defaultMass,
          visible: true,
        },
      ]);
      setVectorOptions((prev) => ({ ...prev, showCenterOfMass: true }));
      setActiveSeriesId('series-1');
    } else if (sampleId === 'tracker-two-carts') {
      setSeriesList([
        {
          id: 'series-1',
          name: 'Cart 1',
          color: '#ef4444',
          points: [],
          mass: sample.defaultMass,
          visible: true,
        },
        {
          id: 'series-2',
          name: 'Cart 2',
          color: '#2563eb',
          points: [],
          mass: sample.defaultMass,
          visible: true,
        },
      ]);
      setVectorOptions((prev) => ({ ...prev, showCenterOfMass: true }));
      setActiveSeriesId('series-1');
    } else {
      setSeriesList([
        {
          id: 'series-1',
          name: sample.id.includes('ball') || sample.id.includes('parabola') ? 'Ball' : 'Object 1',
          color: '#2563eb',
          points: [],
          mass: sample.defaultMass,
          visible: true,
        },
      ]);
      setActiveSeriesId('series-1');
    }

    setAutotrackTemplate(null);
    setLastMatchResult(null);

    setTimeout(() => {
      handleSeekToStart();
    }, 200);
  };

  const handleResetScaleToDefault = () => {
    const sample = REAL_EXPERIMENT_VIDEOS.find((s) => s.id === activeSampleId);
    if (sample?.autoCalibrate) {
      handleUpdateScale({
        p1: { ...sample.autoCalibrate.rulerP1 },
        p2: { ...sample.autoCalibrate.rulerP2 },
        distanceInMeters: sample.rulerRealLength,
        displayValue: sample.rulerRealLength,
        unit: 'm',
        isCalibrated: true,
      });
    }
  };

  const handleUploadVideo = (file: File) => {
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setActiveSampleId(null);
    setFps(30);
    fpsRef.current = 30;
    setStreamFps(30);
    streamFpsRef.current = 30;
    setIsPlaying(false);
    currentFrameRef.current = 0;
    setCurrentFrame(0);
    setCurrentTime(0);
    setSeriesList((prev) => prev.map((s) => ({ ...s, points: [] })));
    setAutotrackTemplate(null);
    setLastMatchResult(null);
    setTimeout(() => {
      handleSeekToStart();
    }, 200);
  };

  const handleUploadHonorsVideo = (file: File) => {
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setSeriesList((prev) => prev.map((series) => ({ ...series, points: [] })));
    setAutotrackTemplate(null);
    setLastMatchResult(null);
  };

  const handleSaveWebcamVideo = (url: string) => {
    setVideoUrl(url);
    setActiveSampleId(null);
    setFps(30);
    fpsRef.current = 30;
    setStreamFps(30);
    streamFpsRef.current = 30;
    setIsPlaying(false);
    currentFrameRef.current = 0;
    setCurrentFrame(0);
    setCurrentTime(0);
    setSeriesList((prev) => prev.map((s) => ({ ...s, points: [] })));
    setAutotrackTemplate(null);
    setLastMatchResult(null);
    setTimeout(() => {
      handleSeekToStart();
    }, 200);
  };

  // ----------------------------------------------------
  // Autotracker Implementation
  // ----------------------------------------------------
  const handleOpenAutotrack = () => {
    setIsAutotrackOpen(true);
    setActiveTool('track');
    if (!autotrackTemplateRef.current) {
      setIsSelectingAutotrackFeature(true);
      setAutotrackStatus('Click or drag a box on the moving object to lock target.');
    }
  };

  const handleSelectFeaturePoint = (
    px: Point2D,
    customSize?: { width: number; height: number }
  ) => {
    const video = videoRef.current;
    if (!video) return;

    const physFps = Math.max(1, fpsRef.current);
    const frameNow = currentFrameRef.current;
    const physTimeNow = frameToPhysicsTime(frameNow, physFps);

    const templateInput = customSize
      ? { width: customSize.width, height: customSize.height }
      : autotrackConfigRef.current.templateSize;
    const t = extractTemplate(video, px, templateInput, physFps, frameNow, physTimeNow);
    if (t) {
      setAutotrackTemplate(t);
      autotrackTemplateRef.current = t;
      autotrackVelocityRef.current = { dx: 0, dy: 0 };
      const initialMatch: AutotrackMatchResult = {
        found: true,
        bestPoint: px,
        score: 1.0,
        searchWindow: {
          x: px.x - autotrackConfigRef.current.searchRadius,
          y: px.y - autotrackConfigRef.current.searchRadius,
          width: autotrackConfigRef.current.searchRadius * 2,
          height: autotrackConfigRef.current.searchRadius * 2,
        },
      };
      setLastMatchResult(initialMatch);
      lastMatchResultRef.current = initialMatch;

      handleAddPoint(activeSeriesIdRef.current, px, frameNow, physTimeNow);
      setIsSelectingAutotrackFeature(false);
      setAutotrackStatus(`Target locked at frame ${frameNow}. Press Autotrack All or Step.`);
      setIsAutotrackOpen(true);
    }
  };

  const performSingleAutotrackStep = async (): Promise<boolean> => {
    const video = videoRef.current;
    const template = autotrackTemplateRef.current;
    if (!video || !template) return false;

    video.pause();
    setIsPlaying(false);

    const physFps = Math.max(1, fpsRef.current);
    const sFps = streamFpsRef.current > 0 ? streamFpsRef.current : physFps;
    const vidDur =
      video.duration && !isNaN(video.duration) && isFinite(video.duration)
        ? video.duration
        : videoDurationRef.current;
    const maxStreamFrame = getMaxStreamFrame(vidDur, sFps);

    const nextFrame = currentFrameRef.current + 1;
    const nextPhysTime = frameToPhysicsTime(nextFrame, physFps);
    const currentTrim = trimRangeRef.current;

    if (
      nextFrame > maxStreamFrame ||
      (currentTrim.isTrimmed && nextPhysTime > currentTrim.endTime + 0.0001)
    ) {
      setAutotrackStatus('Reached end of analysis clip.');
      return false;
    }

    const seekTime = frameToVideoSeekTime(nextFrame, sFps, vidDur);
    manualSeekLockUntilRef.current = performance.now() + 450;
    const seekedOk = await seekVideoFrame(video, seekTime);
    if (!seekedOk && !autotrackLoopRef.current) {
      return false;
    }

    currentFrameRef.current = nextFrame;
    setCurrentFrame(nextFrame);
    setCurrentTime(nextPhysTime);

    const seriesIdToTrack = activeSeriesIdRef.current;
    const activeSeries =
      seriesListRef.current.find((s) => s.id === seriesIdToTrack) || seriesListRef.current[0];
    const pts = activeSeries ? activeSeries.points : [];

    const lastPt = pts.length > 0 ? pts[pts.length - 1].px : template.centerPx;
    const cfg = autotrackConfigRef.current;
    const vel = autotrackVelocityRef.current;

    let predictedDx = vel.dx;
    let predictedDy = vel.dy;
    if (pts.length >= 2) {
      const pLast = pts[pts.length - 1];
      const pPrev = pts[pts.length - 2];
      const df = Math.max(1, pLast.frame - pPrev.frame);
      // Damped per-frame velocity projection avoids wild parabolic overshoot on bounces/impacts
      predictedDx = 0.85 * ((pLast.px.x - pPrev.px.x) / df);
      predictedDy = 0.85 * ((pLast.px.y - pPrev.px.y) / df);
    }

    const predMag = Math.hypot(predictedDx, predictedDy);
    const maxPredShift = Math.max(12, cfg.searchRadius * 0.85);
    if (predMag > maxPredShift) {
      const clampScale = maxPredShift / predMag;
      predictedDx *= clampScale;
      predictedDy *= clampScale;
    }

    const predictedPoint = {
      x: lastPt.x + predictedDx,
      y: lastPt.y + predictedDy,
    };

    const match = matchTemplate(video, template, predictedPoint, cfg, lastPt);
    setLastMatchResult(match);
    lastMatchResultRef.current = match;

    if (match.found) {
      autotrackVelocityRef.current = {
        dx: match.bestPoint.x - lastPt.x,
        dy: match.bestPoint.y - lastPt.y,
      };

      handleAddPoint(seriesIdToTrack, match.bestPoint, nextFrame, nextPhysTime);
      setAutotrackStatus(
        `Tracked frame ${nextFrame} (${(match.score * 100).toFixed(0)}% match)`
      );
      return true;
    } else {
      setAutotrackStatus(
        `Low match at frame ${nextFrame} (${(match.score * 100).toFixed(0)}%). Paused for check.`
      );
      return false;
    }
  };

  const handleStartAutotrack = async () => {
    if (!autotrackTemplateRef.current) return;
    const video = videoRef.current;
    if (!video) return;

    const physFps = Math.max(1, fpsRef.current);
    const sFps = streamFpsRef.current > 0 ? streamFpsRef.current : physFps;
    const vidDur =
      video.duration && !isNaN(video.duration) && isFinite(video.duration)
        ? video.duration
        : videoDurationRef.current;
    const maxStreamFrame = getMaxStreamFrame(vidDur, sFps);
    const currentTrim = trimRangeRef.current;
    const atTrimEnd =
      currentTrim.isTrimmed && frameToPhysicsTime(currentFrameRef.current, physFps) >= currentTrim.endTime;

    if (currentFrameRef.current >= maxStreamFrame || atTrimEnd) {
      const startFrame = currentTrim.isTrimmed
        ? Math.max(0, Math.round(currentTrim.startTime * physFps))
        : 0;
      const seekTime = frameToVideoSeekTime(startFrame, sFps, vidDur);
      manualSeekLockUntilRef.current = performance.now() + 450;
      await seekVideoFrame(video, seekTime);
      currentFrameRef.current = startFrame;
      setCurrentFrame(startFrame);
      setCurrentTime(frameToPhysicsTime(startFrame, physFps));
      autotrackVelocityRef.current = { dx: 0, dy: 0 };
      setAutotrackStatus('Rewound to start. Beginning autotrack...');
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    setIsAutotracking(true);
    autotrackLoopRef.current = true;

    while (autotrackLoopRef.current) {
      const success = await performSingleAutotrackStep();
      if (!success || !autotrackLoopRef.current) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    setIsAutotracking(false);
    autotrackLoopRef.current = false;
  };

  const handleStopAutotrack = () => {
    setIsAutotracking(false);
    autotrackLoopRef.current = false;
    setAutotrackStatus('Autotrack paused.');
  };

  const handleChangePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
    if (pipVideoRef.current) {
      pipVideoRef.current.playbackRate = rate;
    }
  };

  const handleAddNotebookCard = (card: Omit<NotebookCard, 'id' | 'timestamp'>) => {
    const newCard: NotebookCard = {
      ...card,
      labId: card.labId ?? notebookState.activeLabId,
      id: `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setNotebookState((prev) => ({
      ...prev,
      cards: [newCard, ...prev.cards],
    }));
    if (notebookToastTimerRef.current) {
      clearTimeout(notebookToastTimerRef.current);
    }
    setNotebookToast(`Saved "${card.title}" to Lab Notebook`);
    notebookToastTimerRef.current = setTimeout(() => {
      setNotebookToast(null);
    }, 3000);
  };

  const handleExportExcel = () => {
    const sample = REAL_EXPERIMENT_VIDEOS.find((v) => v.id === activeSampleId);
    exportToExcel(seriesList, scale, origin, sample?.title || 'Kinematics Experiment');
  };

  const handleExportProject = () => {
    const projectData = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      activeSampleId,
      videoUrl,
      fps,
      scale,
      origin,
      seriesList,
      vectorOptions,
      notebookState,
    };
    exportToJson(projectData, 'fizziq_experiment.fiz');
  };

  const handleCaptureGraphSnapshot = useCallback(() => {
    const chartCanvas = (document.querySelector('canvas[role="img"]') ||
      document.querySelector('.chartjs-render-monitor') ||
      document.querySelector('.flex-1 canvas')) as HTMLCanvasElement | null;
    const isVisibleInDom = Boolean(
      chartCanvas &&
        chartCanvas.offsetParent !== null &&
        chartCanvas.width > 10 &&
        chartCanvas.height > 10
    );
    const activeS = seriesList.find((s) => s.id === activeSeriesId) || seriesList[0];
    const totalPts = activeS?.points.length || 0;

    if (isVisibleInDom && chartCanvas) {
      // Composite transparent Chart.js canvas onto crisp white background so labels are legible anywhere
      const whiteCanvas = document.createElement('canvas');
      whiteCanvas.width = chartCanvas.width;
      whiteCanvas.height = chartCanvas.height;
      const wCtx = whiteCanvas.getContext('2d');
      let imgUrl = chartCanvas.toDataURL('image/png');
      if (wCtx) {
        wCtx.fillStyle = '#ffffff';
        wCtx.fillRect(0, 0, whiteCanvas.width, whiteCanvas.height);
        wCtx.drawImage(chartCanvas, 0, 0);
        imgUrl = whiteCanvas.toDataURL('image/png');
      }
      return {
        title: `Kinematics Graph Snapshot (${activeS?.name || 'Object 1'})`,
        content: `Recorded kinematics curve across ${totalPts} analyzed frames with calibrated scale ${scale.distanceInMeters} ${scale.unit}.`,
        imageUrl: imgUrl,
        dataSnippet: {
          'Tracked Object': activeS?.name || 'Object 1',
          'Data Points': totalPts,
          Mass: `${activeS?.mass ?? 0.15} kg`,
          'Calibration Scale': `${scale.distanceInMeters} ${scale.unit}`,
        },
      };
    }

    // When in Notebook view (Graph DOM hidden/stale), render a dedicated offscreen plot with regression fit
    const labTemplate =
      LAB_WORKSHEET_TEMPLATES.find((t) => t.id === notebookState.activeLabId) ||
      getLabTemplateForSample(activeSampleId || 'fizziq-parabola');
    return renderOffscreenGraphSnapshot(seriesList, activeSeriesId, scale, labTemplate);
  }, [seriesList, activeSeriesId, scale, activeSampleId, notebookState.activeLabId]);

  const handleCaptureTrajectorySnapshot = useCallback(() => {
    const video = videoRef.current;
    if (!video) return null;
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    try {
      ctx.drawImage(video, 0, 0, w, h);
    } catch {
      // ignore
    }

    seriesList.forEach((s) => {
      if (!s.visible) return;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = 2;

      if (s.points.length > 1) {
        ctx.beginPath();
        s.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.px.x, pt.px.y);
          else ctx.lineTo(pt.px.x, pt.px.y);
        });
        ctx.stroke();
      }

      s.points.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.px.x, pt.px.y, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(String(idx + 1), pt.px.x + 6, pt.px.y - 4);
        ctx.fillStyle = s.color;
      });
    });

    if (scale.isCalibrated) {
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(scale.p1.x, scale.p1.y);
      ctx.lineTo(scale.p2.x, scale.p2.y);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(0, h - 36, w, 36);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Motion Trajectory Capture', 16, h - 13);
    ctx.fillStyle = '#ffffff';
    ctx.font = '12px sans-serif';
    const totalPts = seriesList.reduce((acc, s) => acc + s.points.length, 0);
    ctx.fillText(
      `t = ${currentTime.toFixed(3)}s | Scale: ${scale.distanceInMeters} ${scale.unit} | Points: ${totalPts}`,
      190,
      h - 13
    );

    return canvas.toDataURL('image/png');
  }, [seriesList, scale, currentTime]);

  const handleExportSnapshot = () => {
    const video = videoRef.current;
    if (!video) return;

    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = video.videoWidth || 1280;
    snapCanvas.height = video.videoHeight || 720;
    const ctx = snapCanvas.getContext('2d');
    if (!ctx) return;

    // Draw frame
    ctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);

    // Overlay bottom banner
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(0, snapCanvas.height - 46, snapCanvas.width, 46);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Inter, sans-serif';
    ctx.fillText('Lab-ove and Beyond', 20, snapCanvas.height - 18);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px Inter, sans-serif';
    const activeSeries = seriesList.find((s) => s.id === activeSeriesId);
    const scalePxLen = Math.hypot(scale.p2.x - scale.p1.x, scale.p2.y - scale.p1.y) || 1;
    const pxPerMeter = (scalePxLen / (scale.distanceInMeters || 1)).toFixed(1);
    ctx.fillText(
      `Frame ${currentFrame} | t = ${currentTime.toFixed(3)}s | Scale: ${pxPerMeter} px/m | Points: ${activeSeries?.points.length || 0}`,
      210,
      snapCanvas.height - 18
    );

    const snapDataUrl = snapCanvas.toDataURL('image/png');

    // Download PNG
    const a = document.createElement('a');
    a.download = `fizziq-tracker-frame-${currentFrame}.png`;
    a.href = snapDataUrl;
    a.click();

    // Auto-record snapshot evidence into Lab Notebook
    handleAddNotebookCard({
      type: 'snapshot',
      title: `Motion Tracker Snapshot Frame ${currentFrame} (t = ${currentTime.toFixed(2)}s)`,
      content: `Video tracker snapshot recorded at frame ${currentFrame} (time = ${currentTime.toFixed(3)}s) with ${activeSeries?.points.length || 0} tracked points. Scale: ${pxPerMeter} px/m.`,
      imageUrl: snapDataUrl,
      dataSnippet: {
        'Video Frame': currentFrame,
        'Time Elapsed': `${currentTime.toFixed(3)} s`,
        'Total Tracked Points': activeSeries?.points.length || 0,
        'Calibration Scale': `${scale.distanceInMeters} ${scale.unit} (${pxPerMeter} px/m)`,
      },
    });
  };

  const totalPointsCount = seriesList.reduce((sum, s) => sum + s.points.length, 0);

  return (
    <div className="h-full h-screen w-full flex flex-col bg-slate-100 text-slate-800 overflow-hidden font-sans print:h-auto print:overflow-visible print:block print:bg-white">
      {/* Top Navbar */}
      <Navbar
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        onSelectSample={loadExperimentVideo}
        onUploadVideo={handleUploadVideo}
        onOpenWebcam={() => setIsWebcamOpen(true)}
        onOpenHelp={() => setIsHelpOpen(true)}
        onExportCsv={() => exportToCsv(seriesList)}
        onExportExcel={handleExportExcel}
        onExportProject={handleExportProject}
        onResetPoints={handleResetPoints}
        hasPoints={totalPointsCount > 0}
        activeSampleId={activeSampleId}
        onOpenVideoLibrary={() => setIsVideoLibraryOpen(true)}
        notebookCardCount={notebookState.cards.length}
      />

      {/* Main Workspace */}
      <main className="flex-1 flex min-h-0 relative overflow-hidden print:overflow-visible print:h-auto print:block">
        {/* Tracker Workspace */}
        <div
          className={`flex flex-col min-h-0 border-r border-slate-300 transition-all duration-200 bg-white ${
            viewMode === 'tracker'
              ? 'w-full'
              : viewMode === 'split'
              ? 'w-full lg:w-[54%] xl:w-[52%]'
              : 'hidden'
          }`}
        >
          <VideoTracker
            videoUrl={videoUrl}
            videoRef={videoRef}
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            scale={scale}
            onUpdateScale={handleUpdateScale}
            onResetScaleToDefault={handleResetScaleToDefault}
            origin={origin}
            onUpdateOrigin={handleUpdateOrigin}
            seriesList={seriesList}
            activeSeriesId={activeSeriesId}
            onAddPoint={handleAddPoint}
            onUpdatePoint={handleUpdatePoint}
            onDeletePoint={handleDeletePoint}
            currentFrame={currentFrame}
            currentTime={currentTime}
            fps={fps}
            advanceStep={advanceStep}
            onStepFrame={handleStepFrame}
            vectorOptions={vectorOptions}
            centerOfMassPoints={centerOfMassPoints}
            hoveredPointTime={hoveredPointTime}
            onHoverPoint={setHoveredPointTime}
            autotrackTemplate={autotrackTemplate}
            autotrackConfig={autotrackConfig}
            lastMatchResult={lastMatchResult}
            isSelectingAutotrackFeature={isSelectingAutotrackFeature}
            onSelectFeaturePoint={handleSelectFeaturePoint}
            onCancelSelectFeature={() => setIsSelectingAutotrackFeature(false)}
            onOpenAutotrack={handleOpenAutotrack}
            duration={duration}
            onSeekToStart={handleSeekToStart}
            onSeekTime={handleSeekTime}
            onResetPoints={handleResetPoints}
          />

          <TrackerControls
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onStepFrame={handleStepFrame}
            onSeekToStart={handleSeekToStart}
            currentTime={currentTime}
            duration={duration}
            currentFrame={currentFrame}
            totalFrames={getMaxStreamFrame(videoDuration, effectiveStreamFps)}
            fps={fps}
            onChangeFps={handleChangeFps}
            onSeekTime={handleSeekTime}
            advanceStep={advanceStep}
            onChangeAdvanceStep={setAdvanceStep}
            playbackRate={playbackRate}
            onChangePlaybackRate={handleChangePlaybackRate}
            trimRange={trimRange}
            onUpdateTrimRange={setTrimRange}
            scale={scale}
            onUpdateScale={handleUpdateScale}
            origin={origin}
            onUpdateOrigin={handleUpdateOrigin}
            seriesList={seriesList}
            activeSeriesId={activeSeriesId}
            onSelectSeries={setActiveSeriesId}
            onAddSeries={handleAddSeries}
            onChangeMass={handleChangeMass}
            pointCount={totalPointsCount}
            vectorOptions={vectorOptions}
            onToggleVector={handleToggleVector}
            onChangeVectorScale={(s) => setVectorOptions((prev) => ({ ...prev, vectorScale: s }))}
            onOpenAutotrack={handleOpenAutotrack}
            onExportSnapshot={handleExportSnapshot}
            onOpenStroboscope={() => setIsStroboscopeOpen(true)}
          />
        </div>

        {/* Scientific Graph Workspace */}
        <div
          className={`flex flex-col min-h-0 transition-all duration-200 bg-slate-50 ${
            viewMode === 'graph'
              ? 'w-full'
              : viewMode === 'split'
              ? 'flex-1'
              : 'hidden'
          }`}
        >
          <KinematicsGraph
            seriesList={seriesList}
            activeSeriesId={activeSeriesId}
            currentTime={currentTime}
            hoveredPointTime={hoveredPointTime}
            onHoverPoint={setHoveredPointTime}
            onSeekTime={handleSeekTime}
            onAddToNotebook={handleAddNotebookCard}
          />
        </div>

        {/* Data Table Spreadsheet Workspace */}
        {viewMode === 'table' && (
          <div className="w-full h-full flex flex-col min-h-0 bg-slate-50">
            <DataTable
              seriesList={seriesList}
              activeSeriesId={activeSeriesId}
              onSelectSeries={setActiveSeriesId}
              currentTime={currentTime}
              fps={fps}
              onSeekTime={handleSeekTime}
              onDeletePoint={handleDeletePoint}
            />
          </div>
        )}

        {/* Sound & Acoustics Studio Workspace */}
        {viewMode === 'sound' && (
          <div className="w-full h-full flex flex-col min-h-0 bg-slate-100">
            <SoundStudio onAddToNotebook={handleAddNotebookCard} />
          </div>
        )}

        {/* Digital Lab Notebook (Cahier d'expériences) Workspace */}
        {viewMode === 'notebook' && (
          <div className="w-full h-full flex flex-col min-h-0 bg-slate-100 print:h-auto print:overflow-visible print:bg-white">
            <LabNotebook
              notebookState={notebookState}
              onUpdateNotebook={setNotebookState}
              seriesList={seriesList}
              scale={scale}
              origin={origin}
              activeSampleId={activeSampleId}
              onJumpToView={handleViewModeChange}
              onCaptureGraphSnapshot={handleCaptureGraphSnapshot}
              onCaptureTrajectorySnapshot={handleCaptureTrajectorySnapshot}
            />
          </div>
        )}

        {/* Multi-Topic Physics Suite (Rotational, Optics, E&M, Thermo) */}
        {viewMode === 'physics-suites' && (
          <div className="w-full h-full flex flex-col min-h-0 bg-slate-100">
            <PhysicsSuite
              onAddToNotebook={handleAddNotebookCard}
              onSelectSampleVideo={(videoId) => {
                loadExperimentVideo(videoId);
                const sample = ALL_LOCAL_EXPERIMENT_VIDEOS.find((item) => item.id === videoId);
                if (!sample?.courseTags?.includes('Honors Physics')) {
                  handleViewModeChange('split');
                }
              }}
            />
          </div>
        )}

        {viewMode === 'video-lab' && activeSampleId && (
          <VideoLabWorkspace
            sample={ALL_LOCAL_EXPERIMENT_VIDEOS.find((sample) => sample.id === activeSampleId) || ALL_LOCAL_EXPERIMENT_VIDEOS[0]}
            videoUrl={resolveMediaUrl(videoUrl)}
            fps={fps}
            onUploadVideo={handleUploadHonorsVideo}
            onAddToNotebook={handleAddNotebookCard}
          />
        )}

        {/* Picture-in-Picture Mini Video Player in Graph Mode */}
        {viewMode === 'graph' && showPip && videoUrl && (
          <div
            style={pipPosition ? { left: `${pipPosition.x}px`, top: `${pipPosition.y}px`, bottom: 'auto', right: 'auto' } : undefined}
            className={`fixed z-40 w-72 rounded-xl overflow-hidden bg-white shadow-xl border border-slate-300 flex flex-col select-none ${
              pipPosition ? '' : 'bottom-4 right-4'
            } ${isPipDragging ? 'ring-2 ring-blue-500 shadow-2xl' : ''}`}
          >
            <div
              onMouseDown={handlePipMouseDown}
              className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 cursor-grab active:cursor-grabbing hover:bg-slate-200/70 transition-colors"
              title="Drag to reposition window"
            >
              <span className="flex items-center gap-1.5 text-blue-700">
                <GripHorizontal className="w-3.5 h-3.5 text-slate-400" />
                <Sparkles className="w-3.5 h-3.5" />
                <span>Synchronized Video</span>
              </span>
              <button
                onClick={() => setShowPip(false)}
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded hover:bg-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div
              className="relative aspect-video bg-black cursor-pointer"
              onClick={handleTogglePlay}
            >
              <video
                ref={pipVideoRef}
                src={resolveMediaUrl(videoUrl)}
                muted
                playsInline
                className="w-full h-full object-contain pointer-events-none"
              />
              <div className="absolute inset-0 bg-black/10 hover:bg-transparent flex items-center justify-center group transition">
                <div className="p-2 rounded-full bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition shadow">
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </div>
              </div>
            </div>

            <div className="p-2 bg-slate-50 flex items-center justify-between gap-2 text-xs">
              <button
                onClick={() => handleStepFrame(-1)}
                className="p-1 rounded hover:bg-slate-200 text-slate-700"
                title="-1 Frame"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleTogglePlay}
                className="p-1 px-2.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => handleStepFrame(1)}
                className="p-1 rounded hover:bg-slate-200 text-slate-700"
                title="+1 Frame"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-xs font-bold text-blue-700 ml-auto">
                t = {currentTime.toFixed(2)}s
              </span>
            </div>
          </div>
        )}

        {/* Autotracker Floating Modal */}
        <AutotrackModal
          isOpen={isAutotrackOpen}
          onClose={() => setIsAutotrackOpen(false)}
          template={autotrackTemplate}
          config={autotrackConfig}
          onChangeConfig={setAutotrackConfig}
          isAutotracking={isAutotracking}
          onStartAutotrack={handleStartAutotrack}
          onStopAutotrack={handleStopAutotrack}
          onStepAutotrack={performSingleAutotrackStep}
          onResetTemplate={() => {
            setAutotrackTemplate(null);
            setLastMatchResult(null);
            setAutotrackStatus('Template cleared.');
          }}
          onSelectFeatureMode={() => setIsSelectingAutotrackFeature(true)}
          isSelectingFeature={isSelectingAutotrackFeature}
          lastScore={lastMatchResult?.score ?? null}
          statusMessage={autotrackStatus}
          currentTime={currentTime}
          duration={duration}
          fps={fps}
          onSeekToStart={handleSeekToStart}
          vectorOptions={vectorOptions}
          onToggleVector={handleToggleVector}
        />
        {/* Floating Notebook Toast Confirmation */}
        {notebookToast && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-indigo-700 text-white px-4 py-2 rounded-full shadow-xl border border-indigo-400 flex items-center gap-2 text-xs font-bold print:hidden">
            <BookOpen className="w-3.5 h-3.5" />
            <span>{notebookToast}</span>
            {viewMode !== 'notebook' && (
              <button
                type="button"
                onClick={() => {
                  setNotebookToast(null);
                  handleViewModeChange('notebook');
                }}
                className="ml-1 px-2 py-0.5 rounded bg-white text-indigo-700 hover:bg-indigo-50 text-[11px] font-extrabold transition"
              >
                Open Notebook
              </button>
            )}
          </div>
        )}
      </main>

      {/* Camera, Help & Video Library Modals */}
      <VideoLibraryModal
        isOpen={isVideoLibraryOpen}
        onClose={() => setIsVideoLibraryOpen(false)}
        activeSampleId={activeSampleId}
        onSelectVideo={loadExperimentVideo}
      />

      <WebcamRecorder
        isOpen={isWebcamOpen}
        onClose={() => setIsWebcamOpen(false)}
        onSaveVideo={handleSaveWebcamVideo}
      />

      <HelpGuide isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

      <StroboscopeModal
        isOpen={isStroboscopeOpen}
        onClose={() => setIsStroboscopeOpen(false)}
        videoUrl={videoUrl}
        fps={fps}
        duration={duration}
        seriesList={seriesList}
        scale={scale}
        onAddToNotebook={handleAddNotebookCard}
      />
    </div>
  );
};

export default App;
