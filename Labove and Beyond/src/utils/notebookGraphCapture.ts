import { CalibrationScale, RegressionResult, TrackSeries, VariableType } from '../types/physics';
import { LabWorksheetTemplate } from '../data/labTemplates';
import { fitExponential, fitLinear, fitQuadratic, fitSine } from './regression';

const VARIABLE_AXIS_LABELS: Record<string, { label: string; yAxis: string; unit: string }> = {
  x: { label: 'Position X(t)', yAxis: 'Horizontal Position x (m)', unit: 'm' },
  y: { label: 'Height Y(t)', yAxis: 'Vertical Position y (m)', unit: 'm' },
  trajectory: { label: 'Trajectory Y(X)', yAxis: 'Vertical Position y (m)', unit: 'm' },
  vx: { label: 'Velocity Vx(t)', yAxis: 'Horizontal Velocity vx (m/s)', unit: 'm/s' },
  vy: { label: 'Velocity Vy(t)', yAxis: 'Vertical Velocity vy (m/s)', unit: 'm/s' },
  v: { label: 'Speed V(t)', yAxis: 'Speed v (m/s)', unit: 'm/s' },
  ax: { label: 'Acceleration Ax(t)', yAxis: 'Horizontal Accel ax (m/s²)', unit: 'm/s²' },
  ay: { label: 'Acceleration Ay(t)', yAxis: 'Vertical Accel ay (m/s²)', unit: 'm/s²' },
  px_m: { label: 'Momentum Px(t)', yAxis: 'Momentum px (kg·m/s)', unit: 'kg·m/s' },
  py_m: { label: 'Momentum Py(t)', yAxis: 'Momentum py (kg·m/s)', unit: 'kg·m/s' },
  p: { label: 'Total Momentum P(t)', yAxis: 'Momentum p (kg·m/s)', unit: 'kg·m/s' },
  omega: { label: 'Angular Velocity ω(t)', yAxis: 'Angular Velocity ω (rad/s)', unit: 'rad/s' },
  theta: { label: 'Polar Angle θ(t)', yAxis: 'Angle θ (deg)', unit: 'deg' },
  kineticEnergy: { label: 'Kinetic Energy Ek(t)', yAxis: 'Kinetic Energy Ek (J)', unit: 'J' },
  potentialEnergy: { label: 'Potential Energy Ep(t)', yAxis: 'Potential Energy Ep (J)', unit: 'J' },
  totalEnergy: { label: 'Total Mechanical Energy Em(t)', yAxis: 'Total Energy Em (J)', unit: 'J' },
};

const KNOWN_POINT_VARIABLES = new Set<VariableType>([
  'y',
  'x',
  'trajectory',
  'r',
  'theta',
  'vy',
  'vx',
  'v',
  'vr',
  'vtheta',
  'omega',
  'ay',
  'ax',
  'a',
  'ac',
  'at',
  'alpha',
  'px_m',
  'py_m',
  'p',
  'fx',
  'fy',
  'f',
  'angularMomentum',
  'torque',
  'kineticEnergy',
  'potentialEnergy',
  'totalEnergy',
  'work',
]);

export function resolvePlottableVariable(rawVar?: string): VariableType {
  if (rawVar && KNOWN_POINT_VARIABLES.has(rawVar as VariableType)) {
    return rawVar as VariableType;
  }
  return 'y';
}

export function renderOffscreenGraphSnapshot(
  seriesList: TrackSeries[],
  activeSeriesId: string,
  scale: CalibrationScale,
  template: LabWorksheetTemplate
): {
  title: string;
  content: string;
  imageUrl?: string;
  dataSnippet: Record<string, string | number>;
} {
  const variable = resolvePlottableVariable(template.recommendedGraph.yVariable);
  const isTrajectory = variable === 'trajectory';
  const axisMeta = VARIABLE_AXIS_LABELS[variable] || VARIABLE_AXIS_LABELS.y;
  const visibleSeries = seriesList.filter((s) => s.visible && s.points.length > 0);
  const activeS = seriesList.find((s) => s.id === activeSeriesId) || visibleSeries[0] || seriesList[0];
  const totalPts = visibleSeries.reduce((sum, s) => sum + s.points.length, 0);

  // Compute regression fit on active series when sufficient points exist
  let fitResult: RegressionResult | null = null;
  if (activeS && activeS.points.length >= 3) {
    const valid = activeS.points.filter((pt) => {
      if (isTrajectory) return typeof pt.x === 'number' && typeof pt.y === 'number';
      const val = pt[variable as keyof typeof pt];
      return typeof val === 'number' && !isNaN(val as number);
    });
    const xs = valid.map((pt) => (isTrajectory ? pt.x : pt.time));
    const ys = valid.map((pt) => (isTrajectory ? pt.y : (pt[variable as keyof typeof pt] as number)));

    if (xs.length >= 2) {
      const regType = template.recommendedGraph.regressionType;
      if (regType === 'linear') fitResult = fitLinear(xs, ys);
      else if (regType === 'quadratic') fitResult = fitQuadratic(xs, ys);
      else if (regType === 'sine') fitResult = fitSine(xs, ys);
      else if (regType === 'exponential') fitResult = fitExponential(xs, ys);
    }
  }

  let imgUrl: string | undefined;
  if (typeof document !== 'undefined') {
    const width = 920;
    const height = 520;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      // Crisp white background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Header bar
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, 48);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 48);
      ctx.lineTo(width, 48);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${axisMeta.label} — ${template.title}`, 22, 30);

      const pad = { left: 82, right: 34, top: 76, bottom: 62 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;

      const allXY: { x: number; y: number }[] = [];
      const seriesXY = visibleSeries.map((s) => {
        const pts = s.points
          .filter((pt) => {
            if (isTrajectory) return typeof pt.x === 'number' && typeof pt.y === 'number';
            const val = pt[variable as keyof typeof pt];
            return typeof val === 'number' && !isNaN(val as number);
          })
          .map((pt) => {
            const p = {
              x: isTrajectory ? pt.x : pt.time,
              y: isTrajectory ? pt.y : (pt[variable as keyof typeof pt] as number),
            };
            allXY.push(p);
            return p;
          });
        return { series: s, pts };
      });

      if (allXY.length === 0) {
        ctx.strokeStyle = '#cbd5e1';
        ctx.strokeRect(pad.left, pad.top, plotW, plotH);
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('No tracked points recorded yet for this plot', pad.left + plotW / 2, pad.top + plotH / 2);
      } else {
        let minX = Math.min(...allXY.map((p) => p.x));
        let maxX = Math.max(...allXY.map((p) => p.x));
        let minY = Math.min(...allXY.map((p) => p.y));
        let maxY = Math.max(...allXY.map((p) => p.y));

        if (maxX - minX < 1e-6) {
          minX -= 0.5;
          maxX += 0.5;
        }
        if (maxY - minY < 1e-6) {
          minY -= 0.5;
          maxY += 0.5;
        }

        const xMargin = (maxX - minX) * 0.06;
        const yMargin = (maxY - minY) * 0.1;
        minX -= xMargin;
        maxX += xMargin;
        minY -= yMargin;
        maxY += yMargin;

        const mapX = (x: number) => pad.left + ((x - minX) / (maxX - minX)) * plotW;
        const mapY = (y: number) => pad.top + plotH - ((y - minY) / (maxY - minY)) * plotH;

        // Gridlines & tick labels (5 divisions)
        ctx.font = '11px monospace';
        const ticks = 5;
        for (let i = 0; i <= ticks; i++) {
          const frac = i / ticks;
          const gx = pad.left + frac * plotW;
          const valX = minX + frac * (maxX - minX);
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(gx, pad.top);
          ctx.lineTo(gx, pad.top + plotH);
          ctx.stroke();

          ctx.fillStyle = '#475569';
          ctx.textAlign = 'center';
          ctx.fillText(valX.toFixed(2), gx, pad.top + plotH + 18);

          const gy = pad.top + plotH - frac * plotH;
          const valY = minY + frac * (maxY - minY);
          ctx.beginPath();
          ctx.moveTo(pad.left, gy);
          ctx.lineTo(pad.left + plotW, gy);
          ctx.stroke();

          ctx.textAlign = 'right';
          ctx.fillText(valY.toFixed(2), pad.left - 10, gy + 4);
        }

        // Plot border
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(pad.left, pad.top, plotW, plotH);

        // Series curves and markers
        seriesXY.forEach(({ series, pts }) => {
          if (pts.length === 0) return;
          ctx.strokeStyle = series.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          pts.forEach((p, idx) => {
            const px = mapX(p.x);
            const py = mapY(p.y);
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();

          pts.forEach((p) => {
            const px = mapX(p.x);
            const py = mapY(p.y);
            ctx.fillStyle = series.color;
            ctx.beginPath();
            ctx.arc(px, py, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          });
        });

        // Regression overlay
        if (fitResult) {
          ctx.save();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          const steps = 60;
          for (let i = 0; i <= steps; i++) {
            const rx = minX + xMargin + ((maxX - minX - 2 * xMargin) * i) / steps;
            const ry = fitResult.predict(rx);
            const px = mapX(rx);
            const py = Math.max(pad.top, Math.min(pad.top + plotH, mapY(ry)));
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();

          // Fit equation pill
          ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1.2;
          const labelText = `Fit: ${fitResult.equation}  (R² = ${fitResult.rSquared.toFixed(4)})`;
          ctx.font = 'bold 12px monospace';
          const tw = ctx.measureText(labelText).width;
          ctx.fillRect(pad.left + 12, pad.top + 10, tw + 18, 24);
          ctx.strokeRect(pad.left + 12, pad.top + 10, tw + 18, 24);
          ctx.fillStyle = '#92400e';
          ctx.textAlign = 'left';
          ctx.fillText(labelText, pad.left + 21, pad.top + 26);
        }

        // Axes labels
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isTrajectory ? 'Horizontal Position x (m)' : 'Time t (s)', pad.left + plotW / 2, height - 16);

        ctx.save();
        ctx.translate(22, pad.top + plotH / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(axisMeta.yAxis, 0, 0);
        ctx.restore();
      }

      imgUrl = canvas.toDataURL('image/png');
    }
  }

  const snippet: Record<string, string | number> = {
    'Tracked Object': activeS?.name || 'Object 1',
    'Plotted Variable': axisMeta.label,
    'Data Points': totalPts,
    Mass: `${activeS?.mass ?? 0.15} kg`,
    Scale: `${scale.distanceInMeters} ${scale.unit || 'm'}`,
  };
  if (fitResult) {
    snippet['Regression Fit'] = fitResult.equation;
    snippet['R²'] = fitResult.rSquared.toFixed(4);
  }

  return {
    title: `Kinematics Graph: ${axisMeta.label} (${activeS?.name || 'Object 1'})`,
    content: fitResult
      ? `Regression fit for ${axisMeta.label}: ${fitResult.equation} (R² = ${fitResult.rSquared.toFixed(4)}) across ${totalPts} tracked points.`
      : `Recorded ${axisMeta.label} across ${totalPts} analyzed frames (scale: ${scale.distanceInMeters} ${scale.unit || 'm'}).`,
    imageUrl: imgUrl,
    dataSnippet: snippet,
  };
}
