export type MotionRegime = "MU" | "MUV" | "FREE_FALL";
export type UnitMode = "mps" | "kmh";
export type PresetId = "braking" | "meeting" | "vertical";

export interface BodyParams {
  s0: number; // meters
  v0: number; // m/s (canonical SI)
  a: number;  // m/s^2
}

export interface KinematicsState {
  s: number;
  v: number;
  a: number;
}

export interface QuadraticAnalysis {
  isQuadratic: boolean;
  vertexT: number | null;
  vertexS: number | null;
  roots: number[];
  deltaS: number;
  vSquaredCheck: number;
}

export function effectiveAcceleration(body: BodyParams, regime: MotionRegime): number {
  if (regime === "MU") return 0;
  if (regime === "FREE_FALL") return -Math.abs(body.a);
  return body.a;
}

export function evaluateBody(body: BodyParams, t: number, regime: MotionRegime): KinematicsState {
  const a = effectiveAcceleration(body, regime);
  const v = body.v0 + a * t;
  const s = body.s0 + body.v0 * t + 0.5 * a * t * t;
  return { s, v, a };
}

export function toDisplaySpeed(mps: number, unit: UnitMode): number {
  return unit === "kmh" ? mps * 3.6 : mps;
}

export function fromDisplaySpeed(val: number, unit: UnitMode): number {
  return unit === "kmh" ? val / 3.6 : val;
}

export function speedUnitLabel(unit: UnitMode): string {
  return unit === "kmh" ? "km/h" : "m/s";
}

export function computeMeetingTime(
  b1: BodyParams,
  b2: BodyParams,
  regime: MotionRegime
): { t: number; s: number } | null {
  const a1 = effectiveAcceleration(b1, regime);
  const a2 = effectiveAcceleration(b2, regime);
  const A = 0.5 * (a1 - a2);
  const B = b1.v0 - b2.v0;
  const C = b1.s0 - b2.s0;

  const eps = 1e-6;
  const candidates: number[] = [];

  if (Math.abs(A) < eps) {
    if (Math.abs(B) > eps) {
      const t = -C / B;
      if (t >= 0) candidates.push(t);
    }
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const sqrtD = Math.sqrt(disc);
      const t1 = (-B - sqrtD) / (2 * A);
      const t2 = (-B + sqrtD) / (2 * A);
      if (t1 >= 0) candidates.push(t1);
      if (t2 >= 0) candidates.push(t2);
    }
  }

  if (candidates.length === 0) return null;
  const tMin = Math.min(...candidates);
  const s = evaluateBody(b1, tMin, regime).s;
  return { t: tMin, s };
}

export function analyzeMath(body: BodyParams, t: number, regime: MotionRegime): QuadraticAnalysis {
  const a = effectiveAcceleration(body, regime);
  const cur = evaluateBody(body, t, regime);
  const deltaS = cur.s - body.s0;
  const vSquaredCheck = body.v0 * body.v0 + 2 * a * deltaS;

  if (Math.abs(a) < 1e-6) {
    const roots: number[] = [];
    if (Math.abs(body.v0) > 1e-6) {
      roots.push(-body.s0 / body.v0);
    }
    return {
      isQuadratic: false,
      vertexT: null,
      vertexS: null,
      roots,
      deltaS,
      vSquaredCheck,
    };
  }

  const vertexT = -body.v0 / a;
  const vertexS = evaluateBody(body, vertexT, regime).s;
  const disc = body.v0 * body.v0 - 2 * a * body.s0;
  const roots: number[] = [];
  if (disc >= 0) {
    const sqrtD = Math.sqrt(disc);
    roots.push((-body.v0 - sqrtD) / a, (-body.v0 + sqrtD) / a);
    roots.sort((x, y) => x - y);
  }

  return {
    isQuadratic: true,
    vertexT,
    vertexS,
    roots,
    deltaS,
    vSquaredCheck,
  };
}

export interface PresetConfig {
  regime: MotionRegime;
  bodyA: BodyParams;
  bodyB: BodyParams;
  useBodyB: boolean;
  tMax: number;
}

export function getPreset(id: PresetId): PresetConfig {
  switch (id) {
    case "braking":
      return {
        regime: "MUV",
        bodyA: { s0: 0, v0: 20, a: -4 },
        bodyB: { s0: 60, v0: 0, a: 0 },
        useBodyB: false,
        tMax: 8,
      };
    case "meeting":
      return {
        regime: "MUV",
        bodyA: { s0: 0, v0: 14, a: 0 },
        bodyB: { s0: 90, v0: -6, a: -1 },
        useBodyB: true,
        tMax: 10,
      };
    case "vertical":
      return {
        regime: "FREE_FALL",
        bodyA: { s0: 5, v0: 25, a: 10 },
        bodyB: { s0: 40, v0: 0, a: 10 },
        useBodyB: false,
        tMax: 6,
      };
  }
}
