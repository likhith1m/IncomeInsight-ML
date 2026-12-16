import { useState } from "react";
import { api } from "../../IncomeInsight/api";
import type {
  GlobalImportanceReport,
  LocalExplanation,
  ModelKey,
  PredictionInput,
  SessionHistoryItem,
} from "../../IncomeInsight/types";
import { LocalExplanationViz } from "../../IncomeInsight/Visualizations";
import { EmptyAwaitingState } from "../DashboardCharts";

interface ExplainableAIPageProps {
  importance: GlobalImportanceReport | null;
  lastPrediction: SessionHistoryItem | null;
  isConnected: boolean;
  onRetry: () => void;
}

const SAMPLE_PROFILES: Record<string, { label: string; input: PredictionInput }> = {
  exec: {
    label: "Senior Exec (42y, Masters)",
    input: {
      age: 42,
      workclass: "Private",
      education: "Masters",
      marital_status: "Married-civ-spouse",
      occupation: "Exec-managerial",
      relationship: "Husband",
      race: "White",
      sex: "Male",
      capital_gain: 5178,
      capital_loss: 0,
      hours_per_week: 50,
      native_country: "United-States",
      model_name: "best",
    },
  },
  service: {
    label: "Early Career (23y, HS-grad)",
    input: {
      age: 23,
      workclass: "Private",
      education: "HS-grad",
      marital_status: "Never-married",
      occupation: "Other-service",
      relationship: "Not-in-family",
      race: "White",
      sex: "Female",
      capital_gain: 0,
      capital_loss: 0,
      hours_per_week: 35,
      native_country: "United-States",
      model_name: "best",
    },
  },
};

const ExplainableAIPage = ({
  importance,
  lastPrediction,
  isConnected,
  onRetry,
}: ExplainableAIPageProps) => {
  const [selectedModel, setSelectedModel] = useState<string>("best");
  const [metricMode, setMetricMode] = useState<"shap" | "perm">("shap");
  const [localExp, setLocalExp] = useState<LocalExplanation | null>(
    lastPrediction?.explanation || null
  );
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [localErr, setLocalErr] = useState<string | null>(null);

  if (!importance) {
    return (
      <EmptyAwaitingState
        title="Explainable AI metrics unavailable"
        message="Connect the FastAPI backend to inspect SHAP attributions and permutation importance."
        onRetry={onRetry}
      />
    );
  }

  const activeModelKey =
    selectedModel === "best" || !importance.by_model[selectedModel]
      ? importance.best_model
      : selectedModel;

  const rows = [...importance.by_model[activeModelKey]].sort((a, b) =>
    metricMode === "shap"
      ? b.mean_abs_shap - a.mean_abs_shap
      : b.permutation_importance - a.permutation_importance
  );
  const maxVal = Math.max(
    0.001,
    ...rows.map((r) =>
      metricMode === "shap"
        ? r.mean_abs_shap
        : Math.max(0, r.permutation_importance)
    )
  );

  const runSampleExplanation = async (key: "exec" | "service") => {
    if (!isConnected) return;
    setLoadingLocal(true);
    setLocalErr(null);
    try {
      const base = SAMPLE_PROFILES[key].input;
      const res = await api.explain(
        { ...base, model_name: activeModelKey as ModelKey },
        10
      );
      setLocalExp(res);
    } catch (err) {
      setLocalErr(
        err instanceof Error ? err.message : "Failed to compute SHAP explanation."
      );
    } finally {
      setLoadingLocal(false);
    }
  };

  return (
    <>
      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Global Feature Importance</h3>
              <p className="dash-card-desc">
                Switch between SHAP Mean |SHAP| and Held-Out Permutation Importance
                across all 12 features.
              </p>
            </div>
            <div className="dash-pill-group">
              <button
                type="button"
                className={`dash-pill-btn ${metricMode === "shap" ? "active" : ""}`}
                onClick={() => setMetricMode("shap")}
              >
                SHAP
              </button>
              <button
                type="button"
                className={`dash-pill-btn ${metricMode === "perm" ? "active" : ""}`}
                onClick={() => setMetricMode("perm")}
              >
                Permutation
              </button>
            </div>
          </div>

          <div className="dash-pill-group" style={{ alignSelf: "flex-start" }}>
            {Object.keys(importance.by_model).map((k) => (
              <button
                key={k}
                type="button"
                className={`dash-pill-btn ${activeModelKey === k ? "active" : ""}`}
                onClick={() => setSelectedModel(k)}
              >
                {k.replace("_", " ")}
              </button>
            ))}
          </div>

          <div className="ii-bar-list">
            {rows.map((r) => {
              const val =
                metricMode === "shap"
                  ? r.mean_abs_shap
                  : Math.max(0, r.permutation_importance);
              return (
                <div key={r.feature} className="ii-bar-row">
                  <div className="ii-bar-meta">
                    <span>
                      <strong>{r.label}</strong>
                    </span>
                    <span>
                      {val.toFixed(5)}
                      {metricMode === "perm" ? ` (±${r.permutation_std.toFixed(4)})` : ""}
                    </span>
                  </div>
                  <div className="ii-bar-track" style={{ height: 8 }}>
                    <div
                      className="ii-bar-fill"
                      style={{ width: `${(val / maxVal) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="dash-note-box">{importance.note}</div>
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Individual Prediction Explanation</h3>
              <p className="dash-card-desc">
                Inspect positive (toward &gt;$50K) and negative (toward &le;$50K)
                feature contributions.
              </p>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="dash-ghost-btn"
                disabled={!isConnected || loadingLocal}
                onClick={() => void runSampleExplanation("exec")}
              >
                {SAMPLE_PROFILES.exec.label}
              </button>
              <button
                type="button"
                className="dash-ghost-btn"
                disabled={!isConnected || loadingLocal}
                onClick={() => void runSampleExplanation("service")}
              >
                {SAMPLE_PROFILES.service.label}
              </button>
            </div>
          </div>

          {localErr && <div className="dash-note-box is-warn">{localErr}</div>}

          {loadingLocal ? (
            <EmptyAwaitingState
              title="Computing SHAP attributions..."
              message="Running TreeExplainer / LinearExplainer on the selected profile."
            />
          ) : localExp ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="dash-note-box">
                {localExp.natural_language_explanation}
              </div>
              <LocalExplanationViz explanation={localExp} />
            </div>
          ) : (
            <EmptyAwaitingState
              title="No individual explanation selected"
              message="Run a profile in Income Prediction or click a sample profile button above to compute live SHAP attributions."
            />
          )}
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Interpreting Model Decisions Responsibly</h3>
            <p className="dash-card-desc">
              Methodological and ethical safeguards built into IncomeInsight XAI.
            </p>
          </div>
        </div>
        <div className="dash-grid-3">
          <div className="dash-flow-step">
            <span className="dash-flow-num">SHAP + Fallback</span>
            <strong>Additive Attributions</strong>
            <p>
              TreeExplainer explains Random Forest &amp; Decision Tree;
              LinearExplainer explains Logistic Regression; Permutation
              Importance validates held-out ROC-AUC impact.
            </p>
          </div>
          <div className="dash-flow-step">
            <span className="dash-flow-num">Statistical Only</span>
            <strong>Correlation &ne; Causation</strong>
            <p>
              High SHAP weights show patterns learned from 1994 census records,
              never proof that an attribute causes higher or lower income.
            </p>
          </div>
          <div className="dash-flow-step">
            <span className="dash-flow-num">Ethics</span>
            <strong>Protected Attributes</strong>
            <p>
              Sensitive variables like <code>sex</code> and <code>race</code> are
              exposed for auditability and are never legitimate criteria for
              judging individual worth or eligibility.
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

export default ExplainableAIPage;
