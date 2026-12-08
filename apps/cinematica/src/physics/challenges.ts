import { BodyParams, MotionRegime } from "./kinematics";

export type ChallengeKind = "braking" | "meeting" | "vertical";

export interface ChallengeProblem {
  kind: ChallengeKind;
  title: string;
  statement: string;
  unit: string;
  expectedValue: number;
  tolerance: number;
  regime: MotionRegime;
  bodyA: BodyParams;
  bodyB: BodyParams;
  useBodyB: boolean;
  tMax: number;
  obstaclePos?: number;
  hints: [string, string];
  diagnoseMistake: (attempt: number) => string | null;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function generateChallenge(kind?: ChallengeKind): ChallengeProblem {
  const kinds: ChallengeKind[] = ["braking", "meeting", "vertical"];
  const chosen = kind ?? kinds[randInt(0, kinds.length - 1)];

  if (chosen === "braking") {
    const v0Kmh = [54, 72, 90, 108][randInt(0, 3)];
    const v0Mps = v0Kmh / 3.6;
    const decelMag = [2, 2.5, 4, 5][randInt(0, 3)];
    const stopDist = (v0Mps * v0Mps) / (2 * decelMag);
    const obstacle = Math.round(stopDist + randInt(5, 15));

    return {
      kind: "braking",
      title: "Frenagem antes do obstáculo (ENEM)",
      statement: `Um carro trafega a ${v0Kmh} km/h em linha reta quando o motorista avista um obstáculo a ${obstacle} m à frente e freia com desaceleração constante de ${decelMag} m/s². Qual é a distância percorrida até parar completamente (em metros)?`,
      unit: "m",
      expectedValue: stopDist,
      tolerance: 0.6,
      regime: "MUV",
      bodyA: { s0: 0, v0: v0Mps, a: -decelMag },
      bodyB: { s0: obstacle, v0: 0, a: 0 },
      useBodyB: false,
      tMax: Math.ceil(v0Mps / decelMag) + 2,
      obstaclePos: obstacle,
      hints: [
        `Converta a velocidade inicial para m/s dividindo ${v0Kmh} km/h por 3,6.`,
        `Use a Equação de Torricelli com v = 0: 0² = v₀² + 2·(-${decelMag})·Δs.`,
      ],
      diagnoseMistake: (attempt) => {
        const forgotKmh = (v0Kmh * v0Kmh) / (2 * decelMag);
        if (Math.abs(attempt - forgotKmh) < 2) {
          return "Diagnóstico: você esqueceu de converter km/h para m/s (dividir por 3,6) antes de usar Torricelli!";
        }
        const forgotHalf = (v0Mps * v0Mps) / decelMag;
        if (Math.abs(attempt - forgotHalf) < 1.5) {
          return "Diagnóstico: faltou dividir por 2 na fórmula Δs = v₀² / (2·|a|).";
        }
        return null;
      },
    };
  }

  if (chosen === "meeting") {
    const tMeet = randInt(4, 10);
    const vA = randInt(8, 16);
    const vB = -randInt(4, 12);
    const dist = (vA - vB) * tMeet;

    return {
      kind: "meeting",
      title: "Encontro de dois móveis (Vestibular)",
      statement: `Dois móveis partem no instante t = 0 s em trajetória retilínea: o Móvel A parte de s₀ = 0 m com velocidade constante de ${vA} m/s, e o Móvel B parte de s₀ = ${dist} m em sentido oposto com velocidade constante de ${Math.abs(vB)} m/s (${vB} m/s). Em que instante (em segundos) eles se encontram?`,
      unit: "s",
      expectedValue: tMeet,
      tolerance: 0.2,
      regime: "MU",
      bodyA: { s0: 0, v0: vA, a: 0 },
      bodyB: { s0: dist, v0: vB, a: 0 },
      useBodyB: true,
      tMax: tMeet + 3,
      hints: [
        "Escreva s_A(t) = s₀A + v_A·t e s_B(t) = s₀B + v_B·t e iguale s_A(t) = s_B(t).",
        `Como estão em sentidos opostos, a velocidade relativa de aproximação é ${vA} + ${Math.abs(vB)} = ${vA - vB} m/s.`,
      ],
      diagnoseMistake: (attempt) => {
        const subtractedSpeeds = vA + vB !== 0 ? dist / Math.abs(vA + vB) : -1;
        if (subtractedSpeeds > 0 && Math.abs(attempt - subtractedSpeeds) < 0.5) {
          return "Diagnóstico: atenção aos sinais! Como os móveis vêm em sentidos opostos, as velocidades se somam na aproximação (v_rel = v_A - v_B).";
        }
        return null;
      },
    };
  }

  const v0 = [20, 25, 30, 35, 40][randInt(0, 4)];
  const g = 10;
  const maxH = (v0 * v0) / (2 * g);

  return {
    kind: "vertical",
    title: "Lançamento Vertical (ENEM)",
    statement: `Um projétil é lançado verticalmente para cima a partir do solo (h₀ = 0 m) com velocidade inicial v₀ = ${v0} m/s. Adotando g = 10 m/s², qual é a altura máxima atingida (em metros)?`,
    unit: "m",
    expectedValue: maxH,
    tolerance: 0.5,
    regime: "FREE_FALL",
    bodyA: { s0: 0, v0, a: g },
    bodyB: { s0: 0, v0: 0, a: g },
    useBodyB: false,
    tMax: (2 * v0) / g + 1,
    hints: [
      "No ponto mais alto da trajetória, a velocidade instantânea v se anula (v = 0 m/s).",
      `Use v² = v₀² - 2·g·h_max ou ache o tempo de subida t_sub = v₀ / g e substitua em h(t).`,
    ],
    diagnoseMistake: (attempt) => {
      const tPeak = v0 / g;
      if (Math.abs(attempt - tPeak) < 0.3) {
        return "Diagnóstico: você calculou o tempo de subida em segundos, mas a pergunta pede a altura máxima em metros!";
      }
      return null;
    },
  };
}
