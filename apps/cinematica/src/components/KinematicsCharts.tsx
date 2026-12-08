import { useEffect, useRef } from "react";
import { BodyParams, evaluateBody, MotionRegime } from "../physics/kinematics";
import { TranslationDict } from "../i18n/translations";

type MetricKind = "s" | "v" | "a";

interface SingleChartProps {
  title: string;
  unit: string;
  metric: MetricKind;
  regime: MotionRegime;
  bodyA: BodyParams;
  bodyB: BodyParams;
  useBodyB: boolean;
  currentTime: number;
  tMax: number;
  showTangent: boolean;
  showArea: boolean;
  note?: string;
}

function SingleChart({
  title,
  unit,
  metric,
  regime,
  bodyA,
  bodyB,
  useBodyB,
  currentTime,
  tMax,
  showTangent,
  showArea,
  note,
}: SingleChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      if (document.hidden) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      const w = rect.width;
      const h = rect.height;
      const padL = 42;
      const padR = 14;
      const padT = 14;
      const padB = 24;

      ctx.fillStyle = "#0e1522";
      ctx.fillRect(0, 0, w, h);

      const steps = 60;
      const bodies = useBodyB ? [bodyA, bodyB] : [bodyA];
      let minY = 0;
      let maxY = 0;

      for (let i = 0; i <= steps; i++) {
        const ti = (tMax * i) / steps;
        for (const b of bodies) {
          const val = evaluateBody(b, ti, regime)[metric];
          minY = Math.min(minY, val);
          maxY = Math.max(maxY, val);
        }
      }

      if (Math.abs(maxY - minY) < 1e-3) {
        minY -= 5;
        maxY += 5;
      } else {
        const margin = (maxY - minY) * 0.14;
        minY -= margin;
        maxY += margin;
      }

      const mapX = (ti: number) => padL + (ti / tMax) * (w - padL - padR);
      const mapY = (y: number) => h - padB - ((y - minY) / (maxY - minY)) * (h - padT - padB);

      // Zero axis
      const yZero = mapY(0);
      if (yZero >= padT && yZero <= h - padB) {
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, yZero);
        ctx.lineTo(w - padR, yZero);
        ctx.stroke();
      }

      // Y-axis ticks
      ctx.fillStyle = "#64748b";
      ctx.font = "10px Inter, sans-serif";
      ctx.fillText(`${maxY.toFixed(0)}${unit}`, 4, padT + 8);
      ctx.fillText(`${minY.toFixed(0)}${unit}`, 4, h - padB);

      // X-axis ticks
      ctx.fillText("0s", padL, h - 6);
      ctx.fillText(`${tMax.toFixed(0)}s`, w - padR - 18, h - 6);

      // Area under curve for Body A (v x t => Δs, a x t => Δv)
      if (showArea && (metric === "v" || metric === "a") && currentTime > 0) {
        ctx.save();
        ctx.fillStyle = "rgba(37, 99, 235, 0.22)";
        ctx.beginPath();
        ctx.moveTo(mapX(0), yZero);
        const areaSteps = 30;
        for (let i = 0; i <= areaSteps; i++) {
          const ti = (currentTime * i) / areaSteps;
          const val = evaluateBody(bodyA, ti, regime)[metric];
          ctx.lineTo(mapX(ti), mapY(val));
        }
        ctx.lineTo(mapX(currentTime), yZero);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Plot curves
      const plotCurve = (b: BodyParams, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const ti = (tMax * i) / steps;
          const val = evaluateBody(b, ti, regime)[metric];
          const px = mapX(ti);
          const py = mapY(val);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };

      plotCurve(bodyA, "#3b82f6");
      if (useBodyB) plotCurve(bodyB, "#f59e0b");

      // Tangent slope at currentTime for Body A (s x t => v, v x t => a)
      if (showTangent && (metric === "s" || metric === "v")) {
        const curA = evaluateBody(bodyA, currentTime, regime);
        const val = curA[metric];
        const slope = metric === "s" ? curA.v : curA.a;
        const dt = tMax * 0.18;
        const t1 = Math.max(0, currentTime - dt);
        const t2 = Math.min(tMax, currentTime + dt);
        const y1 = val + slope * (t1 - currentTime);
        const y2 = val + slope * (t2 - currentTime);

        ctx.save();
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(mapX(t1), mapY(y1));
        ctx.lineTo(mapX(t2), mapY(y2));
        ctx.stroke();
        ctx.restore();
      }

      // Playhead cursor
      const cx = mapX(currentTime);
      ctx.strokeStyle = "rgba(241, 245, 249, 0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, h - padB);
      ctx.stroke();

      // Current value dot
      const curValA = evaluateBody(bodyA, currentTime, regime)[metric];
      ctx.fillStyle = "#60a5fa";
      ctx.beginPath();
      ctx.arc(cx, mapY(curValA), 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const raf = requestAnimationFrame(draw);
    const observer = new ResizeObserver(() => requestAnimationFrame(draw));
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [metric, unit, regime, bodyA, bodyB, useBodyB, currentTime, tMax, showTangent, showArea]);

  const cur = evaluateBody(bodyA, currentTime, regime)[metric];

  return (
    <div className="chart-card">
      <div className="chart-head">
        <span>{title}</span>
        <strong className="chart-val">
          {cur.toFixed(2)} {unit}
        </strong>
      </div>
      <canvas ref={canvasRef} className="chart-canvas" />
      {note && <div className="chart-note">{note}</div>}
    </div>
  );
}

interface KinematicsChartsProps {
  regime: MotionRegime;
  bodyA: BodyParams;
  bodyB: BodyParams;
  useBodyB: boolean;
  currentTime: number;
  tMax: number;
  showTangent: boolean;
  showArea: boolean;
  t: TranslationDict;
}

export default function KinematicsCharts(props: KinematicsChartsProps) {
  const { t, showTangent, showArea, bodyA, currentTime, regime } = props;
  const curA = evaluateBody(bodyA, currentTime, regime);
  const deltaS = curA.s - bodyA.s0;
  const deltaV = curA.v - bodyA.v0;

  return (
    <div className="charts-grid">
      <SingleChart
        {...props}
        title={t.chartPosTitle}
        unit="m"
        metric="s"
        note={showTangent ? `${t.slopeVelNote} = ${curA.v.toFixed(2)} m/s` : undefined}
      />
      <SingleChart
        {...props}
        title={t.chartVelTitle}
        unit="m/s"
        metric="v"
        note={
          showArea
            ? `${t.areaDispNote} = ${deltaS.toFixed(2)} m`
            : showTangent
              ? `${t.slopeAccNote} = ${curA.a.toFixed(2)} m/s²`
              : undefined
        }
      />
      <SingleChart
        {...props}
        title={t.chartAccTitle}
        unit="m/s²"
        metric="a"
        note={showArea ? `${t.areaVelNote} = ${deltaV.toFixed(2)} m/s` : undefined}
      />
    </div>
  );
}
