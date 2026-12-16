import {
  FiActivity,
  FiAward,
  FiCpu,
  FiDatabase,
  FiLayers,
  FiShield,
} from "react-icons/fi";
import type {
  DatasetDistribution,
  DatasetOverview,
  FairnessReport,
  GlobalImportanceReport,
  MissingValuesReport,
  ModelsMetricsSummary,
} from "../../IncomeInsight/types";
import {
  DoughnutChart,
  EmptyAwaitingState,
  GroupedBarChart,
} from "../DashboardCharts";

interface OverviewPageProps {
  overview: DatasetOverview | null;
  distribution: DatasetDistribution | null;
  missingValues: MissingValuesReport | null;
  metrics: ModelsMetricsSummary | null;
  importance: GlobalImportanceReport | null;
  fairness: FairnessReport | null;
  isConnected: boolean;
  onRetry: () => void;
}

const MODEL_COLORS: Record<string, string> = {
  random_forest: "#c2a4ff",
  logistic_regression: "#60a5fa",
  decision_tree: "#fb8dff",
};

const OverviewPage = ({
  overview,
  distribution,
  missingValues,
  metrics,
  importance,
  fairness,
  isConnected,
  onRetry,
}: OverviewPageProps) => {
  const bestModel = metrics ? metrics.models[metrics.best_model] : null;
  const totalMissingCells = missingValues
    ? missingValues.columns.reduce((sum, c) => sum + c.missing_count, 0)
    : null;

  const modelList = metrics
    ? Object.values(metrics.models).sort(
        (a, b) => b.metrics.roc_auc - a.metrics.roc_auc
      )
    : [];

  return (
    <>
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span>Total Dataset Records</span>
            <span className="dash-kpi-icon">
              <FiDatabase size={15} />
            </span>
          </div>
          <div className="dash-kpi-value">
            {overview
              ? overview.raw_records.combined_total.toLocaleString()
              : "Unavailable"}
          </div>
          <div className="dash-kpi-sub">
            {overview
              ? `${overview.raw_records.unique_records.toLocaleString()} unique after deduplication`
              : "Awaiting backend dataset inspection"}
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span>Total Input Features</span>
            <span className="dash-kpi-icon">
              <FiLayers size={15} />
            </span>
          </div>
          <div className="dash-kpi-value">
            {overview ? overview.shape.modelling_features : "Unavailable"}
          </div>
          <div className="dash-kpi-sub">
            {overview
              ? `${overview.shape.numerical_features} numerical • ${overview.shape.categorical_features} categorical`
              : "Awaiting feature schema"}
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span>Missing Values</span>
            <span className="dash-kpi-icon">
              <FiActivity size={15} />
            </span>
          </div>
          <div className="dash-kpi-value">
            {totalMissingCells !== null
              ? totalMissingCells.toLocaleString()
              : "Unavailable"}
          </div>
          <div className="dash-kpi-sub">
            {missingValues
              ? `${missingValues.records_with_any_missing.toLocaleString()} rows (${missingValues.records_with_any_missing_percent}%) with '?'`
              : "Awaiting missing-value scan"}
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span>Income Categories</span>
            <span className="dash-kpi-icon">
              <FiShield size={15} />
            </span>
          </div>
          <div className="dash-kpi-value">
            {distribution ? distribution.target_distribution.length : "Unavailable"}
          </div>
          <div className="dash-kpi-sub">
            {distribution
              ? distribution.target_distribution
                  .map((t) => `${t.label} (${t.percentage}%)`)
                  .join(" • ")
              : "Target: >50K vs <=50K"}
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span>Trained Models</span>
            <span className="dash-kpi-icon">
              <FiCpu size={15} />
            </span>
          </div>
          <div className="dash-kpi-value">
            {metrics ? Object.keys(metrics.models).length : "0"}
          </div>
          <div className="dash-kpi-sub">
            {metrics
              ? "LR • Decision Tree • Random Forest"
              : "Awaiting model training"}
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-head">
            <span>Best Model Performance</span>
            <span className="dash-kpi-icon">
              <FiAward size={15} />
            </span>
          </div>
          <div className="dash-kpi-value">
            {bestModel
              ? `${(bestModel.metrics.roc_auc * 100).toFixed(2)}%`
              : "Unavailable"}
          </div>
          <div className="dash-kpi-sub">
            {bestModel
              ? `${bestModel.name} (ROC-AUC) • Acc ${(bestModel.metrics.accuracy * 100).toFixed(2)}%`
              : "No evaluation results available"}
          </div>
        </div>
      </div>

      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">1. Income Category Distribution</h3>
              <p className="dash-card-desc">
                Actual target balance across deduplicated UCI Adult records.
              </p>
            </div>
          </div>
          {distribution ? (
            <DoughnutChart
              slices={distribution.target_distribution.map((item) => ({
                label: item.label,
                value: item.count,
                percentage: item.percentage,
                color: item.label === ">50K" ? "#fb8dff" : "#8b5cf6",
              }))}
            />
          ) : (
            <EmptyAwaitingState
              title="No distribution data available"
              message={
                isConnected
                  ? "Awaiting dataset distribution response."
                  : "Connect the FastAPI backend to load live dataset statistics."
              }
              onRetry={onRetry}
            />
          )}
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">2. Dataset Feature Overview</h3>
              <p className="dash-card-desc">
                Modelling schema after excluding survey weights &amp; redundant columns.
              </p>
            </div>
          </div>
          {overview ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="dash-kpi-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <div className="dash-kpi-card">
                  <span className="dash-kpi-head">Numerical ({overview.shape.numerical_features})</span>
                  <span style={{ fontSize: 12.5, color: "#eae5ec" }}>
                    {overview.feature_schema.numerical_features.join(", ")}
                  </span>
                </div>
                <div className="dash-kpi-card">
                  <span className="dash-kpi-head">Categorical ({overview.shape.categorical_features})</span>
                  <span style={{ fontSize: 12.5, color: "#eae5ec" }}>
                    {overview.feature_schema.categorical_features.join(", ")}
                  </span>
                </div>
              </div>
              <div className="dash-note-box">
                <strong>Excluded Features:</strong>{" "}
                {Object.entries(overview.excluded_features)
                  .map(([k, v]) => `${k} (${v})`)
                  .join(" ")}
              </div>
            </div>
          ) : (
            <EmptyAwaitingState
              title="No feature schema available"
              message="Connect the backend to inspect dataset attributes."
              onRetry={onRetry}
            />
          )}
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">3. Model Performance Comparison</h3>
              <p className="dash-card-desc">
                Held-out test metrics across all three calibrated scikit-learn pipelines.
              </p>
            </div>
          </div>
          {metrics ? (
            <GroupedBarChart
              categories={["Accuracy", "Precision", "Recall", "F1", "ROC-AUC"]}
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
          ) : (
            <EmptyAwaitingState
              title="Awaiting model training"
              message="No model comparison metrics available yet."
              onRetry={onRetry}
            />
          )}
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">4. Model Evaluation Summary</h3>
              <p className="dash-card-desc">
                {metrics
                  ? metrics.selection_criterion
                  : "Evaluation metrics appear once trained models are loaded."}
              </p>
            </div>
          </div>
          {metrics ? (
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Acc</th>
                    <th>F1</th>
                    <th>ROC-AUC</th>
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
                        {m.name.replace(" Classifier", "")}{" "}
                        {m.key === metrics.best_model && (
                          <span className="dash-badge is-pink">Best</span>
                        )}
                      </td>
                      <td>{(m.metrics.accuracy * 100).toFixed(2)}%</td>
                      <td>{m.metrics.f1_score.toFixed(4)}</td>
                      <td>{m.metrics.roc_auc.toFixed(4)}</td>
                      <td>{m.calibration.calibrated_ece.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyAwaitingState
              title="No evaluation summary available"
              message="Awaiting backend model evaluation results."
            />
          )}
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">5. Feature Importance Overview</h3>
              <p className="dash-card-desc">
                Top statistical drivers ranked by Mean |SHAP| on held-out predictions.
              </p>
            </div>
          </div>
          {importance ? (
            <div className="ii-bar-list">
              {importance.primary_importance.slice(0, 6).map((row) => {
                const maxShap = Math.max(
                  0.001,
                  importance.primary_importance[0]?.mean_abs_shap || 0.1
                );
                return (
                  <div key={row.feature} className="ii-bar-row">
                    <div className="ii-bar-meta">
                      <span>{row.label}</span>
                      <span>
                        |SHAP| {row.mean_abs_shap.toFixed(4)} • Perm{" "}
                        {row.permutation_importance.toFixed(4)}
                      </span>
                    </div>
                    <div className="ii-bar-track">
                      <div
                        className="ii-bar-fill"
                        style={{ width: `${(row.mean_abs_shap / maxShap) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyAwaitingState
              title="No feature importance available"
              message="Awaiting SHAP and permutation importance results."
            />
          )}
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">6. Fairness Analysis Summary</h3>
              <p className="dash-card-desc">
                Group disparity indicators on {fairness?.evaluated_on || "held-out test data"}.
              </p>
            </div>
          </div>
          {fairness ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="dash-grid-2">
                <div className="dash-kpi-card">
                  <span className="dash-kpi-head">Sex Parity Diff</span>
                  <strong className="dash-kpi-value">
                    {fairness.primary_report.sex.demographic_parity_difference.toFixed(4)}
                  </strong>
                  <span className="dash-kpi-sub">
                    EO Diff:{" "}
                    {fairness.primary_report.sex.equal_opportunity_difference.toFixed(4)}
                  </span>
                </div>
                <div className="dash-kpi-card">
                  <span className="dash-kpi-head">Race Parity Diff</span>
                  <strong className="dash-kpi-value">
                    {fairness.primary_report.race.demographic_parity_difference.toFixed(4)}
                  </strong>
                  <span className="dash-kpi-sub">
                    EO Diff:{" "}
                    {fairness.primary_report.race.equal_opportunity_difference.toFixed(4)}
                  </span>
                </div>
              </div>
              <div className="dash-note-box is-warn">
                Fairness metrics quantify empirical disparities in model behavior
                and are diagnostic indicators—not proof that a model is fair.
              </div>
            </div>
          ) : (
            <EmptyAwaitingState
              title="No fairness report available"
              message="Awaiting backend fairness evaluation."
            />
          )}
        </div>
      </div>
    </>
  );
};

export default OverviewPage;
