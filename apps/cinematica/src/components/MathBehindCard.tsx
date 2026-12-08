import { analyzeMath, BodyParams, effectiveAcceleration, evaluateBody, MotionRegime } from "../physics/kinematics";
import { TranslationDict } from "../i18n/translations";

interface MathBehindCardProps {
  body: BodyParams;
  currentTime: number;
  regime: MotionRegime;
  t: TranslationDict;
}

function fmtSigned(n: number): string {
  return n >= 0 ? `+ ${n.toFixed(2)}` : `- ${Math.abs(n).toFixed(2)}`;
}

export default function MathBehindCard({ body, currentTime, regime, t }: MathBehindCardProps) {
  const a = effectiveAcceleration(body, regime);
  const cur = evaluateBody(body, currentTime, regime);
  const analysis = analyzeMath(body, currentTime, regime);

  return (
    <section className="panel math-card">
      <div className="panel-header">
        <h3>{t.mathTitle}</h3>
        <span className="badge-pill">{analysis.isQuadratic ? t.degree2 : t.degree1}</span>
      </div>

      <div className="math-equations">
        <div className="eq-block">
          <span className="eq-label">s(t):</span>
          <code>
            {analysis.isQuadratic
              ? `s(t) = ${body.s0.toFixed(1)} ${fmtSigned(body.v0)}·t ${fmtSigned(0.5 * a)}·t² = ${cur.s.toFixed(2)} m`
              : `s(t) = ${body.s0.toFixed(1)} ${fmtSigned(body.v0)}·t = ${cur.s.toFixed(2)} m`}
          </code>
        </div>

        <div className="eq-block">
          <span className="eq-label">v(t):</span>
          <code>
            v(t) = {body.v0.toFixed(1)} {fmtSigned(a)}·t = {cur.v.toFixed(2)} m/s
          </code>
        </div>

        <div className="eq-block">
          <span className="eq-label">{t.torricelliTitle}:</span>
          <code>
            v² = ({body.v0.toFixed(1)})² + 2·({a.toFixed(1)})·({analysis.deltaS.toFixed(2)}) ={" "}
            {analysis.vSquaredCheck.toFixed(2)} (m/s)²
          </code>
        </div>
      </div>

      <div className="math-meta">
        {analysis.isQuadratic && analysis.vertexT !== null && analysis.vertexS !== null && (
          <div>
            <strong>{t.vertexLabel}:</strong> tᵥ = {analysis.vertexT.toFixed(2)} s, sᵥ ={" "}
            {analysis.vertexS.toFixed(2)} m
          </div>
        )}
        <div>
          <strong>{t.rootsLabel}:</strong>{" "}
          {analysis.roots.length > 0
            ? analysis.roots.map((r) => `${r.toFixed(2)} s`).join("  |  ")
            : t.noRealRoots}
        </div>
      </div>
    </section>
  );
}
