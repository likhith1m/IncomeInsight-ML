import { useState } from "react";
import type { ModelsMetricsSummary } from "../../IncomeInsight/types";
import {
  CurvePlotSvg,
  EmptyAwaitingState,
  GroupedBarChart,
} from "../DashboardCharts";

interface ModelEvaluationPageProps {
  metrics: ModelsMetricsSummary | null;
  onRetry: () => void;
}

const MODEL_COLORS: Record<string, string> = {
  random_forest: "#c2a4ff",
  logistic_regression: "#60a5fa",
  decision_tree: "#fb8dff",
};

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

const ModelEvaluationPage = ({
  metrics,
  onRetry,
}: ModelEvaluationPageProps) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  if (!metrics) {
    return (
      <EmptyAwaitingState
        title="No evaluation results available"
        message="Train or load models via the FastAPI backend to inspect accuracy, ROC-AUC, confusion matrices, and calibration curves."
        onRetry={onRetry}
      />
    );
  }

  const modelList = Object.values(metrics.models).sort(
    (a, b) => b.metrics.roc_auc - a.metrics.roc_auc
  );
  const activeKey =
    selectedKey && metrics.models[selectedKey] ? selectedKey : metrics.best_model;
  const activeModel = metrics.models[activeKey];
  const cm = activeModel.confusion_matrix;

  return (
    <>
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">
              Held-Out Test Model Comparison (n ={" "}
              {metrics.dataset_rows.test_held_out.toLocaleString()})
            </h3>
            <p className="dash-card-desc">{metrics.selection_criterion}</p>
          </div>
          <span className="dash-badge is-pink">
            Selected Best: {metrics.best_model_name}
          </span>
        </div>

        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>Accuracy</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>F1-Score</th>
                <th>ROC-AUC</th>
                <th>PR-AUC</th>
                <th>Brier</th>
                <th>ECE</th>
              </tr>
            </thead>
            <tbody>
              {modelList.map((m) => (
                <tr
                  key={m.key}
                  className={m.key === metrics.best_model ? "is-highlight" : ""}
                >
                  <td>
                    <span
                      className="dash-swatch"
                      style={{
                        background: MODEL_COLORS[m.key] || "#c2a4ff",
                        marginRight: 8,
                      }}
                    />
                    <strong>{m.name}</strong>
                    {m.key === metrics.best_model && (
                      <span className="dash-badge is-pink" style={{ marginLeft: 8 }}>
                        BEST
                      </span>
                    )}
                  </td>
                  <td>{pct(m.metrics.accuracy)}</td>
                  <td>{pct(m.metrics.precision)}</td>
                  <td>{pct(m.metrics.recall)}</td>
                  <td>{m.metrics.f1_score.toFixed(4)}</td>
                  <td>
                    <strong>{m.metrics.roc_auc.toFixed(4)}</strong>
                  </td>
                  <td>{m.metrics.pr_auc.toFixed(4)}</td>
                  <td>{m.calibration.calibrated_brier.toFixed(5)}</td>
                  <td>{m.calibration.calibrated_ece.toFixed(5)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Metric Comparison Chart</h3>
              <p className="dash-card-desc">
                Side-by-side held-out test metrics for all three models.
              </p>
            </div>
          </div>
          <GroupedBarChart
            categories={["Accuracy", "Precision", "Recall", "F1-Score", "ROC-AUC"]}
            series={modelList.map((m) => ({
              name: m.name.replace(" Classifier", ""),
              color: MODEL_COLORS[m.key] || "#c2a4ff",
              values: [
                m.metrics.accuracy,
                m.metrics.precision,
                m.metrics.recall,
                m.metrics.f1_score,
                m.metrics.roc_auc,
              ],
            }))}
          />
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">ROC Curve Comparison</h3>
              <p className="dash-card-desc">
                True Positive Rate vs False Positive Rate across classification thresholds.
              </p>
            </div>
          </div>
          <CurvePlotSvg
            curves={modelList.map((m) => ({
              name: `${m.name.replace(" Classifier", "")} (AUC ${m.metrics.roc_auc.toFixed(4)})`,
              color: MODEL_COLORS[m.key] || "#c2a4ff",
              points: m.roc_curve,
            }))}
            xLabel="False Positive Rate"
            yLabel="True Positive Rate"
            diagonal
          />
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">
                Confusion Matrix &amp; Classification Report
              </h3>
              <p className="dash-card-desc">
                Select any trained model to inspect error distribution.
              </p>
            </div>
            <div className="dash-pill-group">
              {modelList.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  className={`dash-pill-btn ${activeKey === m.key ? "active" : ""}`}
                  onClick={() => setSelectedKey(m.key)}
                >
                  {m.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="ii-cm-grid">
            <div className="ii-cm-corner" />
            <div className="ii-cm-col">Predicted &le;50K</div>
            <div className="ii-cm-col">Predicted &gt;50K</div>

            <div className="ii-cm-row-lbl">Actual &le;50K</div>
            <div className="ii-cm-cell is-good">
              <strong>{cm.tn.toLocaleString()}</strong>
              <span>True Negative</span>
            </div>
            <div className="ii-cm-cell is-warn">
              <strong>{cm.fp.toLocaleString()}</strong>
              <span>False Positive</span>
            </div>

            <div className="ii-cm-row-lbl">Actual &gt;50K</div>
            <div className="ii-cm-cell is-warn">
              <strong>{cm.fn.toLocaleString()}</strong>
              <span>False Negative</span>
            </div>
            <div className="ii-cm-cell is-good">
              <strong>{cm.tp.toLocaleString()}</strong>
              <span>True Positive</span>
            </div>
          </div>

          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Class / Avg</th>
                  <th>Precision</th>
                  <th>Recall</th>
                  <th>F1-Score</th>
                  <th>Support</th>
                </tr>
              </thead>
              <tbody>
                {["<=50K", ">50K", "macro avg", "weighted avg"].map((rowKey) => {
                  const row = activeModel.classification_report[rowKey];
                  if (!row || typeof row === "number") return null;
                  return (
                    <tr key={rowKey}>
                      <td>
                        <strong>{rowKey}</strong>
                      </td>
                      <td>{row.precision.toFixed(4)}</td>
                      <td>{row.recall.toFixed(4)}</td>
                      <td>{row["f1-score"].toFixed(4)}</td>
                      <td>{Math.round(row.support).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Precision-Recall &amp; Calibration</h3>
              <p className="dash-card-desc">
                Precision-Recall trade-off and Brier/ECE calibration verification.
              </p>
            </div>
          </div>
          <CurvePlotSvg
            curves={modelList.map((m) => ({
              name: `${m.name.replace(" Classifier", "")} (PR-AUC ${m.metrics.pr_auc.toFixed(4)})`,
              color: MODEL_COLORS[m.key] || "#c2a4ff",
              points: m.pr_curve,
            }))}
            xLabel="Recall"
            yLabel="Precision"
          />
          <div className="dash-note-box">
            <strong>{activeModel.name} Calibration:</strong>{" "}
            {activeModel.calibration.method} calibration reduced Brier score from{" "}
            {activeModel.calibration.raw_brier.toFixed(5)} to{" "}
            {activeModel.calibration.calibrated_brier.toFixed(5)} and ECE from{" "}
            {activeModel.calibration.raw_ece.toFixed(5)} to{" "}
            {activeModel.calibration.calibrated_ece.toFixed(5)}.
          </div>
        </div>
      </div>
    </>
  );
};

export default ModelEvaluationPage;
