import { useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trophy,
  Languages,
} from "lucide-react";
import SimulationCanvas from "./components/SimulationCanvas";
import KinematicsCharts from "./components/KinematicsCharts";
import MathBehindCard from "./components/MathBehindCard";
import ChallengePanel from "./components/ChallengePanel";
import {
  BodyParams,
  computeMeetingTime,
  fromDisplaySpeed,
  getPreset,
  MotionRegime,
  PresetId,
  speedUnitLabel,
  toDisplaySpeed,
  UnitMode,
} from "./physics/kinematics";
import { ChallengeProblem, generateChallenge } from "./physics/challenges";
import { detectLocale, Locale, translations } from "./i18n/translations";

interface BodyEditorProps {
  title: string;
  color: string;
  body: BodyParams;
  regime: MotionRegime;
  unit: UnitMode;
  disabled?: boolean;
  onChange: (next: BodyParams) => void;
  t: (typeof translations)["pt-BR"];
}

function BodyEditor({
  title,
  color,
  body,
  regime,
  unit,
  disabled,
  onChange,
  t,
}: BodyEditorProps) {
  const displayV0 = Number(toDisplaySpeed(body.v0, unit).toFixed(2));
  const vMin = unit === "kmh" ? -144 : -40;
  const vMax = unit === "kmh" ? 144 : 40;
  const vStep = unit === "kmh" ? 1 : 0.5;

  return (
    <div className="body-editor">
      <div className="body-editor-head">
        <span className="dot" style={{ background: color }} />
        <strong>{title}</strong>
      </div>

      <div className="control-row">
        <label>{regime === "FREE_FALL" ? t.h0Label : t.s0Label}</label>
        <div className="slider-num">
          <input
            type="range"
            min={-50}
            max={150}
            step={1}
            value={body.s0}
            disabled={disabled}
            onChange={(e) => onChange({ ...body, s0: Number(e.target.value) })}
          />
          <input
            type="number"
            step={0.5}
            value={body.s0}
            disabled={disabled}
            onChange={(e) => onChange({ ...body, s0: Number(e.target.value) || 0 })}
          />
        </div>
      </div>

      <div className="control-row">
        <label>
          {t.v0Label} ({speedUnitLabel(unit)})
        </label>
        <div className="slider-num">
          <input
            type="range"
            min={vMin}
            max={vMax}
            step={vStep}
            value={displayV0}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...body, v0: fromDisplaySpeed(Number(e.target.value), unit) })
            }
          />
          <input
            type="number"
            step={vStep}
            value={displayV0}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...body, v0: fromDisplaySpeed(Number(e.target.value) || 0, unit) })
            }
          />
        </div>
      </div>

      {regime !== "MU" && (
        <div className="control-row">
          <label>{regime === "FREE_FALL" ? t.gLabel : t.aLabel}</label>
          <div className="slider-num">
            <input
              type="range"
              min={regime === "FREE_FALL" ? 1 : -15}
              max={regime === "FREE_FALL" ? 20 : 15}
              step={0.2}
              value={body.a}
              disabled={disabled}
              onChange={(e) => onChange({ ...body, a: Number(e.target.value) })}
            />
            <input
              type="number"
              step={0.2}
              value={body.a}
              disabled={disabled}
              onChange={(e) => onChange({ ...body, a: Number(e.target.value) || 0 })}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => detectLocale());
  const t = translations[locale];

  const [studyMode, setStudyMode] = useState<"explore" | "challenge">("explore");
  const [regime, setRegime] = useState<MotionRegime>("MUV");
  const [unit, setUnit] = useState<UnitMode>("mps");
  const [bodyA, setBodyA] = useState<BodyParams>({ s0: 0, v0: 20, a: -4 });
  const [bodyB, setBodyB] = useState<BodyParams>({ s0: 80, v0: -5, a: 0 });
  const [useBodyB, setUseBodyB] = useState<boolean>(false);

  const [tMax, setTMax] = useState<number>(8);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  const [showTangent, setShowTangent] = useState<boolean>(true);
  const [showArea, setShowArea] = useState<boolean>(true);

  const [challenge, setChallenge] = useState<ChallengeProblem>(() => generateChallenge());

  const lastTickRef = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) {
      lastTickRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (now: number) => {
      if (document.hidden) {
        lastTickRef.current = now;
        rafId = requestAnimationFrame(step);
        return;
      }

      if (lastTickRef.current !== null) {
        const dt = ((now - lastTickRef.current) / 1000) * playbackSpeed;
        setCurrentTime((prev) => {
          const next = prev + dt;
          if (next >= tMax) {
            setPlaying(false);
            return tMax;
          }
          return next;
        });
      }
      lastTickRef.current = now;
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, playbackSpeed, tMax]);

  const meetingPoint = useMemo(() => {
    if (!useBodyB) return null;
    return computeMeetingTime(bodyA, bodyB, regime);
  }, [useBodyB, bodyA, bodyB, regime]);

  const applyPreset = (id: PresetId) => {
    const p = getPreset(id);
    setPlaying(false);
    setCurrentTime(0);
    setRegime(p.regime);
    setBodyA(p.bodyA);
    setBodyB(p.bodyB);
    setUseBodyB(p.useBodyB);
    setTMax(p.tMax);
  };

  const enterChallengeMode = (nextChallenge?: ChallengeProblem) => {
    const c = nextChallenge ?? generateChallenge();
    setChallenge(c);
    setStudyMode("challenge");
    setPlaying(false);
    setCurrentTime(0);
    setRegime(c.regime);
    setBodyA(c.bodyA);
    setBodyB(c.bodyB);
    setUseBodyB(c.useBodyB);
    setTMax(c.tMax);
  };

  const stepFrame = (dir: -1 | 1) => {
    setPlaying(false);
    setCurrentTime((prev) => Math.max(0, Math.min(tMax, prev + dir * 0.05)));
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">FM</div>
          <div>
            <h1>{t.appTitle}</h1>
            <p>{t.appSubtitle}</p>
          </div>
        </div>

        <div className="topbar-controls">
          <div className="segmented">
            <button
              className={studyMode === "explore" ? "active" : ""}
              onClick={() => setStudyMode("explore")}
            >
              <Compass size={15} /> {t.modeExplore}
            </button>
            <button
              className={studyMode === "challenge" ? "active" : ""}
              onClick={() => enterChallengeMode()}
            >
              <Trophy size={15} /> {t.modeChallenge}
            </button>
          </div>

          <button
            className="btn-secondary btn-sm"
            onClick={() => setLocale((l) => (l === "pt-BR" ? "en-US" : "pt-BR"))}
            title="Idioma / Language"
          >
            <Languages size={15} /> {locale === "pt-BR" ? "PT-BR" : "EN-US"}
          </button>
        </div>
      </header>

      {studyMode === "challenge" && (
        <ChallengePanel
          challenge={challenge}
          onNewChallenge={() => enterChallengeMode(generateChallenge())}
          t={t}
        />
      )}

      <div className="main-grid">
        <aside className="panel controls-panel">
          <div className="regime-row">
            {(["MU", "MUV", "FREE_FALL"] as MotionRegime[]).map((r) => (
              <button
                key={r}
                className={`pill ${regime === r ? "active" : ""}`}
                disabled={studyMode === "challenge"}
                onClick={() => {
                  setRegime(r);
                  if (r === "FREE_FALL") {
                    setBodyA((b) => ({ ...b, a: Math.abs(b.a) || 9.8 }));
                  }
                }}
              >
                {r === "MU" ? t.regimeMU : r === "MUV" ? t.regimeMUV : t.regimeFreeFall}
              </button>
            ))}
          </div>

          {regime === "FREE_FALL" && <p className="hint-caption">{t.gravityNote}</p>}

          <div className="unit-preset-bar">
            <button
              className="btn-secondary btn-sm"
              onClick={() => setUnit((u) => (u === "mps" ? "kmh" : "mps"))}
            >
              {t.unitLabel}: <strong>{speedUnitLabel(unit)}</strong>
            </button>

            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={useBodyB}
                disabled={studyMode === "challenge"}
                onChange={(e) => setUseBodyB(e.target.checked)}
              />
              <span>{t.enableBodyB}</span>
            </label>
          </div>

          {studyMode === "explore" && (
            <div className="presets-row">
              <span className="presets-label">{t.presetsLabel}</span>
              <button className="chip" onClick={() => applyPreset("braking")}>
                {t.presetBraking}
              </button>
              <button className="chip" onClick={() => applyPreset("meeting")}>
                {t.presetMeeting}
              </button>
              <button className="chip" onClick={() => applyPreset("vertical")}>
                {t.presetVertical}
              </button>
            </div>
          )}

          <BodyEditor
            title={t.bodyA}
            color="#2563eb"
            body={bodyA}
            regime={regime}
            unit={unit}
            disabled={studyMode === "challenge"}
            onChange={setBodyA}
            t={t}
          />

          {useBodyB && (
            <BodyEditor
              title={t.bodyB}
              color="#f59e0b"
              body={bodyB}
              regime={regime}
              unit={unit}
              disabled={studyMode === "challenge"}
              onChange={setBodyB}
              t={t}
            />
          )}

          {useBodyB && (
            <div className="meeting-badge">
              {meetingPoint
                ? `${t.meetingAt}: t = ${meetingPoint.t.toFixed(2)} s (s = ${meetingPoint.s.toFixed(1)} m)`
                : t.noMeeting}
            </div>
          )}

          <div className="math-toggles">
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={showTangent}
                onChange={(e) => setShowTangent(e.target.checked)}
              />
              <span>{t.showTangent}</span>
            </label>
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={showArea}
                onChange={(e) => setShowArea(e.target.checked)}
              />
              <span>{t.showArea}</span>
            </label>
          </div>
        </aside>

        <main className="stage-column">
          <section className="panel stage-panel">
            <SimulationCanvas
              regime={regime}
              bodyA={bodyA}
              bodyB={bodyB}
              useBodyB={useBodyB}
              currentTime={currentTime}
              tMax={tMax}
              obstaclePos={studyMode === "challenge" ? challenge.obstaclePos : undefined}
              meetingPoint={meetingPoint}
              t={t}
            />

            <div className="playback-bar">
              <div className="playback-buttons">
                <button
                  className="btn-primary btn-sm"
                  onClick={() => {
                    if (!playing && currentTime >= tMax) setCurrentTime(0);
                    setPlaying((p) => !p);
                  }}
                >
                  {playing ? <Pause size={15} /> : <Play size={15} />}
                  {playing ? t.pause : t.play}
                </button>
                <button className="btn-secondary btn-sm" onClick={() => stepFrame(-1)} title={t.stepBack}>
                  <SkipBack size={14} />
                </button>
                <button className="btn-secondary btn-sm" onClick={() => stepFrame(1)} title={t.stepForward}>
                  <SkipForward size={14} />
                </button>
                <button
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPlaying(false);
                    setCurrentTime(0);
                  }}
                  title={t.reset}
                >
                  <RotateCcw size={14} />
                </button>
              </div>

              <div className="scrubber-wrap">
                <input
                  type="range"
                  min={0}
                  max={tMax}
                  step={0.02}
                  value={currentTime}
                  onChange={(e) => {
                    setPlaying(false);
                    setCurrentTime(Number(e.target.value));
                  }}
                />
                <span className="time-readout">
                  {t.timeLabel}: <strong>{currentTime.toFixed(2)}s</strong> / {tMax}s
                </span>
              </div>

              <div className="speed-pills">
                {[0.25, 0.5, 1, 2].map((spd) => (
                  <button
                    key={spd}
                    className={`chip ${playbackSpeed === spd ? "active" : ""}`}
                    onClick={() => setPlaybackSpeed(spd)}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h3>{t.chartsTitle}</h3>
            </div>
            <KinematicsCharts
              regime={regime}
              bodyA={bodyA}
              bodyB={bodyB}
              useBodyB={useBodyB}
              currentTime={currentTime}
              tMax={tMax}
              showTangent={showTangent}
              showArea={showArea}
              t={t}
            />
          </section>

          <MathBehindCard body={bodyA} currentTime={currentTime} regime={regime} t={t} />
        </main>
      </div>
    </div>
  );
}
