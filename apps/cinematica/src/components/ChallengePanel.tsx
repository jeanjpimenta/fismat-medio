import { useState } from "react";
import { CheckCircle2, HelpCircle, RefreshCw, AlertTriangle } from "lucide-react";
import { ChallengeProblem } from "../physics/challenges";
import { TranslationDict } from "../i18n/translations";

interface ChallengePanelProps {
  challenge: ChallengeProblem;
  onNewChallenge: () => void;
  t: TranslationDict;
}

export default function ChallengePanel({ challenge, onNewChallenge, t }: ChallengePanelProps) {
  const [answer, setAnswer] = useState("");
  const [hintLevel, setHintLevel] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleCheck = () => {
    const parsed = Number(answer.replace(",", "."));
    if (!Number.isFinite(parsed)) {
      setFeedback({ ok: false, text: t.tryAgainMsg });
      return;
    }

    if (Math.abs(parsed - challenge.expectedValue) <= challenge.tolerance) {
      setFeedback({ ok: true, text: t.correctMsg });
      return;
    }

    const diagnosis = challenge.diagnoseMistake(parsed);
    setFeedback({ ok: false, text: diagnosis ?? t.tryAgainMsg });
  };

  const handleNext = () => {
    setAnswer("");
    setHintLevel(0);
    setFeedback(null);
    onNewChallenge();
  };

  return (
    <section className="panel challenge-panel">
      <div className="panel-header">
        <h3>{challenge.title}</h3>
        <button className="btn-secondary btn-sm" onClick={handleNext}>
          <RefreshCw size={14} /> {t.newChallenge}
        </button>
      </div>

      <p className="challenge-statement">{challenge.statement}</p>

      <div className="challenge-actions">
        <div className="answer-input-wrap">
          <input
            type="text"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={`${t.answerPlaceholder} (${challenge.unit})`}
            onKeyDown={(e) => e.key === "Enter" && handleCheck()}
          />
          <span className="unit-tag">{challenge.unit}</span>
        </div>

        <button className="btn-primary btn-sm" onClick={handleCheck}>
          {t.checkBtn}
        </button>

        {hintLevel < challenge.hints.length && (
          <button className="btn-secondary btn-sm" onClick={() => setHintLevel((h) => h + 1)}>
            <HelpCircle size={14} /> {t.hintBtn} ({hintLevel + 1}/{challenge.hints.length})
          </button>
        )}
      </div>

      {hintLevel > 0 && (
        <div className="hints-box">
          {challenge.hints.slice(0, hintLevel).map((hint, idx) => (
            <p key={idx}>
              <strong>Dica {idx + 1}:</strong> {hint}
            </p>
          ))}
        </div>
      )}

      {feedback && (
        <div className={`feedback-box ${feedback.ok ? "ok" : "err"}`}>
          {feedback.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
}
