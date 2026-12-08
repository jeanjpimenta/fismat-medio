import { useEffect, useRef } from "react";
import { BodyParams, evaluateBody, MotionRegime } from "../physics/kinematics";
import { TranslationDict } from "../i18n/translations";

interface SimulationCanvasProps {
  regime: MotionRegime;
  bodyA: BodyParams;
  bodyB: BodyParams;
  useBodyB: boolean;
  currentTime: number;
  tMax: number;
  obstaclePos?: number;
  meetingPoint: { t: number; s: number } | null;
  t: TranslationDict;
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  color: string,
  label: string,
  vertical = false
) {
  if (Math.abs(dx) < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.5;

  const endX = vertical ? x : x + dx;
  const endY = vertical ? y - dx : y;
  const angle = Math.atan2(endY - y, endX - x);

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  const head = 7;
  ctx.beginPath();
  ctx.moveTo(endX, endY);
  ctx.lineTo(endX - head * Math.cos(angle - Math.PI / 6), endY - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(endX - head * Math.cos(angle + Math.PI / 6), endY - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();

  ctx.font = "600 11px Inter, system-ui, sans-serif";
  ctx.fillText(label, vertical ? endX + 8 : endX - 10, vertical ? endY + 4 : endY - 8);
  ctx.restore();
}

export default function SimulationCanvas({
  regime,
  bodyA,
  bodyB,
  useBodyB,
  currentTime,
  tMax,
  obstaclePos,
  meetingPoint,
  t,
}: SimulationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderFrame = () => {
      if (document.hidden) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      const w = rect.width;
      const h = rect.height;

      // Background
      ctx.fillStyle = "#0e1522";
      ctx.fillRect(0, 0, w, h);

      // Compute position range across [0, tMax]
      let minS = 0;
      let maxS = 50;
      const samples = 40;
      const bodies = useBodyB ? [bodyA, bodyB] : [bodyA];
      for (let i = 0; i <= samples; i++) {
        const ti = (tMax * i) / samples;
        for (const b of bodies) {
          const st = evaluateBody(b, ti, regime);
          minS = Math.min(minS, st.s);
          maxS = Math.max(maxS, st.s);
        }
      }
      if (obstaclePos !== undefined) {
        maxS = Math.max(maxS, obstaclePos + 5);
      }
      const span = Math.max(20, maxS - minS);
      minS -= span * 0.08;
      maxS += span * 0.1;

      const stateA = evaluateBody(bodyA, currentTime, regime);
      const stateB = useBodyB ? evaluateBody(bodyB, currentTime, regime) : null;

      if (regime === "FREE_FALL") {
        // Vertical graduated tower
        const padTop = 26;
        const padBot = 28;
        const axisX = w * 0.34;
        const mapY = (s: number) =>
          padBot + ((maxS - s) / (maxS - minS)) * (h - padTop - padBot) + (padTop - padBot) * 0.5;

        // Ground line at 0m
        const yZero = mapY(0);
        if (yZero > padTop && yZero < h - 8) {
          ctx.strokeStyle = "#334155";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(40, yZero);
          ctx.lineTo(w - 40, yZero);
          ctx.stroke();
          ctx.fillStyle = "#94a3b8";
          ctx.font = "11px Inter, sans-serif";
          ctx.fillText(t.groundLabel, 44, yZero - 6);
        }

        // Vertical ruler
        ctx.strokeStyle = "#243044";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(axisX, padTop);
        ctx.lineTo(axisX, h - padBot);
        ctx.stroke();

        const step = Math.max(5, Math.ceil((maxS - minS) / 6 / 5) * 5);
        ctx.fillStyle = "#64748b";
        ctx.font = "11px Inter, sans-serif";
        for (let m = Math.ceil(minS / step) * step; m <= maxS; m += step) {
          const py = mapY(m);
          ctx.beginPath();
          ctx.moveTo(axisX - 6, py);
          ctx.lineTo(axisX + 6, py);
          ctx.stroke();
          ctx.fillText(`${m} m`, axisX - 44, py + 4);
        }

        const drawVerticalBody = (
          sVal: number,
          vVal: number,
          aVal: number,
          xPos: number,
          color: string,
          label: string
        ) => {
          const py = mapY(sVal);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(xPos, py, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = "#f1f5f9";
          ctx.font = "600 12px Inter, sans-serif";
          ctx.fillText(`${label}: h=${sVal.toFixed(1)} m`, xPos + 20, py + 4);

          drawArrow(ctx, xPos - 26, py, Math.max(-55, Math.min(55, vVal * 2)), "#38bdf8", `v=${vVal.toFixed(1)}`, true);
          drawArrow(ctx, xPos + 26, py, Math.max(-45, Math.min(45, aVal * 3)), "#f59e0b", `a=${aVal.toFixed(1)}`, true);
        };

        drawVerticalBody(stateA.s, stateA.v, stateA.a, w * 0.52, "#2563eb", "A");
        if (stateB) {
          drawVerticalBody(stateB.s, stateB.v, stateB.a, w * 0.72, "#f59e0b", "B");
        }
      } else {
        // Horizontal graduated track
        const padX = 48;
        const trackY = useBodyB ? h * 0.56 : h * 0.62;
        const mapX = (s: number) => padX + ((s - minS) / (maxS - minS)) * (w - padX * 2);

        // Track road
        ctx.strokeStyle = "#243044";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(padX, trackY);
        ctx.lineTo(w - padX, trackY);
        ctx.stroke();

        // Graduations
        const rawStep = (maxS - minS) / 7;
        const step = Math.max(5, Math.ceil(rawStep / 5) * 5);
        ctx.fillStyle = "#64748b";
        ctx.font = "11px Inter, sans-serif";
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.5;
        for (let m = Math.ceil(minS / step) * step; m <= maxS; m += step) {
          const px = mapX(m);
          ctx.beginPath();
          ctx.moveTo(px, trackY - 7);
          ctx.lineTo(px, trackY + 7);
          ctx.stroke();
          ctx.fillText(`${m}m`, px - 12, trackY + 22);
        }

        // Obstacle marker
        if (obstaclePos !== undefined) {
          const ox = mapX(obstaclePos);
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(ox - 5, trackY - 34, 10, 34);
          ctx.font = "600 11px Inter, sans-serif";
          ctx.fillText(`${t.obstacleLabel} (${obstaclePos}m)`, ox - 32, trackY - 40);
        }

        // Meeting marker
        if (useBodyB && meetingPoint) {
          const mx = mapX(meetingPoint.s);
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = "#10b981";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(mx, 22);
          ctx.lineTo(mx, trackY + 6);
          ctx.stroke();
          ctx.fillStyle = "#10b981";
          ctx.font = "600 11px Inter, sans-serif";
          ctx.fillText(
            `${t.meetingAt} t=${meetingPoint.t.toFixed(2)}s (${meetingPoint.s.toFixed(1)}m)`,
            Math.min(w - 190, Math.max(12, mx - 50)),
            18
          );
          ctx.restore();
        }

        const drawCar = (
          sVal: number,
          vVal: number,
          aVal: number,
          yOffset: number,
          color: string,
          label: string
        ) => {
          const px = mapX(sVal);
          const cy = trackY - yOffset;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(px - 18, cy - 12, 36, 20, 6);
          ctx.fill();
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.fillStyle = "#fff";
          ctx.font = "700 11px Inter, sans-serif";
          ctx.fillText(label, px - 4, cy + 2);

          drawArrow(ctx, px, cy - 22, Math.max(-75, Math.min(75, vVal * 2.5)), "#38bdf8", `v=${vVal.toFixed(1)}`);
          drawArrow(ctx, px, cy - 38, Math.max(-65, Math.min(65, aVal * 5)), "#f59e0b", `a=${aVal.toFixed(1)}`);
        };

        drawCar(stateA.s, stateA.v, stateA.a, 18, "#2563eb", "A");
        if (stateB) {
          drawCar(stateB.s, stateB.v, stateB.a, 46, "#f59e0b", "B");
        }
      }

      ctx.restore();
    };

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(renderFrame);

    const observer = new ResizeObserver(() => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(renderFrame);
    });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [regime, bodyA, bodyB, useBodyB, currentTime, tMax, obstaclePos, meetingPoint, t]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: "100%",
        height: "190px",
        display: "block",
        borderRadius: "10px",
        border: "1px solid var(--border)",
      }}
    />
  );
}
