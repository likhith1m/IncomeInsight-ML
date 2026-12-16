import { useState } from "react";
import type {
  ConfusionMatrixData,
  DatasetDistribution,
  DatasetOverview,
  FairnessReport,
  GlobalImportanceReport,
  LocalExplanation,
  MissingValuesReport,
  ModelDetail,
  ModelsMetricsSummary,
  OutlierRow,
  PredictionResult,
} from "./types";

const MODEL_COLORS: Record<string, string> = {
  random_forest: "#c2a4ff",
  logistic_regression: "#fb8dff",
  decision_tree: "#7dd3fc",
};

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export const DatasetOverviewViz = ({
  overview,
  distribution,
  missingValues,
}: {
  overview: DatasetOverview;
  distribution: DatasetDistribution;
  missingValues?: MissingValuesReport;
}) => {
  const [groupTab, setGroupTab] = useState<"sex" | "education" | "age">("sex");
  const activeRows =
    groupTab === "sex"
      ? distribution.by_sex
      : groupTab === "education"
      ? distribution.by_education
      : distribution.by_age_group;

  return (
    <div className="ii-viz-card">
      <div className="ii-viz-title">Dataset Overview & Target Balance</div>
      <div className="ii-stat-grid">
        <div className="ii-stat-box">
          <span className="ii-stat-label">Raw Records</span>
          <strong className="ii-stat-val">
            {overview.raw_records.combined_total.toLocaleString()}
          </strong>
        </div>
        <div className="ii-stat-box">
          <span className="ii-stat-label">Unique Rows</span>
          <strong className="ii-stat-val">
            {overview.raw_records.unique_records.toLocaleString()}
          </strong>
        </div>
        <div className="ii-stat-box">
          <span className="ii-stat-label">Features</span>
          <strong className="ii-stat-val">
            {overview.shape.modelling_features} ({overview.shape.numerical_features}N/
            {overview.shape.categorical_features}C)
          </strong>
        </div>
        <div className="ii-stat-box">
          <span className="ii-stat-label">Train / Cal / Test</span>
          <strong className="ii-stat-val">
            {overview.splits.train_fit_rows.toLocaleString()} /{" "}
            {overview.splits.calibration_rows.toLocaleString()} /{" "}
            {overview.splits.test_rows.toLocaleString()}
          </strong>
        </div>
      </div>

      <div className="ii-sub-label">Target Income Distribution</div>
      <div className="ii-stacked-bar">
        {distribution.target_distribution.map((item) => (
          <div
            key={item.label}
            className={`ii-stacked-seg ${
              item.label === ">50K" ? "is-high" : "is-low"
            }`}
            style={{ width: `${item.percentage}%` }}
            title={`${item.label}: ${item.count.toLocaleString()} (${item.percentage}%)`}
          >
            <span>
              {item.label}: {item.percentage}%
            </span>
          </div>
        ))}
      </div>

      <div className="ii-sub-header">
        <span className="ii-sub-label">&gt;$50K Rate Breakdown</span>
        <div className="ii-mini-tabs">
          <button
            type="button"
            className={groupTab === "sex" ? "active" : ""}
            onClick={() => setGroupTab("sex")}
          >
            Sex
          </button>
          <button
            type="button"
            className={groupTab === "education" ? "active" : ""}
            onClick={() => setGroupTab("education")}
          >
            Education
          </button>
          <button
            type="button"
            className={groupTab === "age" ? "active" : ""}
            onClick={() => setGroupTab("age")}
          >
            Age
          </button>
        </div>
      </div>

      <div className="ii-bar-list">
        {activeRows.map((row) => (
          <div key={row.group} className="ii-bar-row">
            <div className="ii-bar-meta">
              <span>{row.group}</span>
              <span>
                {row.gt_50k_percent}% ({row.gt_50k.toLocaleString()}/
                {row.total.toLocaleString()})
              </span>
            </div>
            <div className="ii-bar-track">
              <div
                className="ii-bar-fill"
                style={{ width: `${Math.min(100, row.gt_50k_percent)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {missingValues && (
        <div className="ii-muted-note">
          Missing &apos;?&apos; markers found in{" "}
          {missingValues.records_with_any_missing.toLocaleString()} rows (
          {missingValues.records_with_any_missing_percent}%) across{" "}
          {missingValues.columns.map((c) => c.column).join(", ")}. Excluded:{" "}
          {Object.keys(overview.excluded_features).join(", ")}.
        </div>
      )}
    </div>
  );
};

export const MissingValuesViz = ({
  overview,
  missingValues,
  outliers,
}: {
  overview: DatasetOverview;
  missingValues: MissingValuesReport;
  outliers: OutlierRow[];
}) => (
  <div className="ii-viz-card">
    <div className="ii-viz-title">Preprocessing, Missing &apos;?&apos; & Outliers</div>
    <div className="ii-bar-list">
      {missingValues.columns.map((col) => (
        <div key={col.column} className="ii-bar-row">
          <div className="ii-bar-meta">
            <span>{col.column}</span>
            <span>
              {col.missing_count.toLocaleString()} ({col.missing_percent}%)
            </span>
          </div>
          <div className="ii-bar-track">
            <div
              className="ii-bar-fill is-pink"
              style={{ width: `${Math.min(100, col.missing_percent * 12)}%` }}
            />
          </div>
        </div>
      ))}
    </div>

    <div className="ii-sub-label">Numerical IQR Outlier Profile</div>
    <div className="ii-table-wrap">
      <table className="ii-table">
        <thead>
          <tr>
            <th>Feature</th>
            <th>Median</th>
            <th>Max</th>
            <th>IQR Outliers</th>
          </tr>
        </thead>
        <tbody>
          {outliers.map((o) => (
            <tr key={o.feature}>
              <td>{o.feature}</td>
              <td>{o.median}</td>
              <td>{o.max.toLocaleString()}</td>
              <td>
                {o.iqr_outlier_count.toLocaleString()} ({o.iqr_outlier_percent}%)
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <ul className="ii-bullet-list">
      {overview.preprocessing_steps.slice(0, 4).map((step, i) => (
        <li key={i}>{step}</li>
      ))}
    </ul>
  </div>
);

const CurveChartSvg = ({
  models,
  curveKey,
  xLabel,
  yLabel,
  diagonal,
}: {
  models: ModelDetail[];
  curveKey: "roc_curve" | "pr_curve";
  xLabel: string;
  yLabel: string;
  diagonal?: boolean;
}) => {
  const w = 260;
  const h = 155;
  const pad = 24;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;

  const toPath = (pts: { x: number; y: number }[]) =>
    pts
      .map((p, idx) => {
        const px = pad + p.x * innerW;
        const py = pad + (1 - p.y) * innerH;
        return `${idx === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="ii-svg-chart" role="img">
      <line
        x1={pad}
        y1={pad}
        x2={pad}
        y2={h - pad}
        stroke="rgba(194,164,255,0.28)"
      />
      <line
        x1={pad}
        y1={h - pad}
        x2={w - pad}
        y2={h - pad}
        stroke="rgba(194,164,255,0.28)"
      />
      {diagonal && (
        <line
          x1={pad}
          y1={h - pad}
          x2={w - pad}
          y2={pad}
          stroke="rgba(234,229,236,0.22)"
          strokeDasharray="3 3"
        />
      )}
      {models.map((m) => (
        <path
          key={m.key}
          d={toPath(m[curveKey])}
          fill="none"
          stroke={MODEL_COLORS[m.key] || "#c2a4ff"}
          strokeWidth={2}
        />
      ))}
      <text x={w / 2} y={h - 5} textAnchor="middle" className="ii-svg-label">
        {xLabel}
      </text>
      <text
        x={9}
        y={h / 2}
        textAnchor="middle"
        transform={`rotate(-90 9 ${h / 2})`}
        className="ii-svg-label"
      >
        {yLabel}
      </text>
    </svg>
  );
};

export const ModelComparisonViz = ({
  summary,
}: {
  summary: ModelsMetricsSummary;
}) => {
  const [curveMode, setCurveMode] = useState<"roc" | "pr">("roc");
  const modelList = Object.values(summary.models).sort(
    (a, b) => b.metrics.roc_auc - a.metrics.roc_auc
  );

  return (
    <div className="ii-viz-card">
      <div className="ii-viz-title">
        Held-Out Test Comparison ({summary.dataset_rows.test_held_out.toLocaleString()} rows)
      </div>

      <div className="ii-table-wrap">
        <table className="ii-table">
          <thead>
            <tr>
              <th>Model</th>
              <th>Acc</th>
              <th>Prec</th>
              <th>Rec</th>
              <th>F1</th>
              <th>ROC-AUC</th>
              <th>ECE</th>
            </tr>
          </thead>
          <tbody>
            {modelList.map((m) => (
              <tr
                key={m.key}
                className={m.key === summary.best_model ? "ii-best-row" : ""}
              >
                <td>
                  <span
                    className="ii-dot"
                    style={{ background: MODEL_COLORS[m.key] || "#c2a4ff" }}
                  />
                  {m.name.replace(" Classifier", "")}
                  {m.key === summary.best_model && (
                    <span className="ii-badge">BEST</span>
                  )}
                </td>
                <td>{pct(m.metrics.accuracy)}</td>
                <td>{pct(m.metrics.precision)}</td>
                <td>{pct(m.metrics.recall)}</td>
                <td>{m.metrics.f1_score.toFixed(3)}</td>
                <td>{m.metrics.roc_auc.toFixed(4)}</td>
                <td>{m.calibration.calibrated_ece.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ii-sub-header">
        <span className="ii-sub-label">
          {curveMode === "roc" ? "ROC Curve" : "Precision-Recall Curve"}
        </span>
        <div className="ii-mini-tabs">
          <button
            type="button"
            className={curveMode === "roc" ? "active" : ""}
            onClick={() => setCurveMode("roc")}
          >
            ROC
          </button>
          <button
            type="button"
            className={curveMode === "pr" ? "active" : ""}
            onClick={() => setCurveMode("pr")}
          >
            PR
          </button>
        </div>
      </div>

      <CurveChartSvg
        models={modelList}
        curveKey={curveMode === "roc" ? "roc_curve" : "pr_curve"}
        xLabel={curveMode === "roc" ? "False Positive Rate" : "Recall"}
        yLabel={curveMode === "roc" ? "True Positive Rate" : "Precision"}
        diagonal={curveMode === "roc"}
      />

      <div className="ii-legend-row">
        {modelList.map((m) => (
          <span key={m.key} className="ii-legend-item">
            <span
              className="ii-dot"
              style={{ background: MODEL_COLORS[m.key] || "#c2a4ff" }}
            />
            {m.name.replace(" Classifier", "")} (
            {curveMode === "roc"
              ? `AUC ${m.metrics.roc_auc.toFixed(3)}`
              : `AP ${m.metrics.pr_auc.toFixed(3)}`}
            )
          </span>
        ))}
      </div>
      <div className="ii-muted-note">{summary.selection_criterion}</div>
    </div>
  );
};

export const ConfusionMatrixViz = ({
  bestModel,
  models,
}: {
  bestModel: string;
  models: Record<
    string,
    {
      name: string;
      confusion_matrix: ConfusionMatrixData;
      metrics: ModelDetail["metrics"];
    }
  >;
}) => {
  const keys = Object.keys(models);
  const [selected, setSelected] = useState(
    keys.includes(bestModel) ? bestModel : keys[0]
  );
  const info = models[selected];
  const cm = info.confusion_matrix;

  return (
    <div className="ii-viz-card">
      <div className="ii-sub-header">
        <span className="ii-viz-title">Confusion Matrix</span>
        <div className="ii-mini-tabs">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              className={selected === k ? "active" : ""}
              onClick={() => setSelected(k)}
            >
              {models[k].name.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="ii-cm-grid">
        <div className="ii-cm-corner" />
        <div className="ii-cm-col">Pred &le;50K</div>
        <div className="ii-cm-col">Pred &gt;50K</div>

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
    </div>
  );
};

export const FeatureImportanceViz = ({
  report,
}: {
  report: GlobalImportanceReport;
}) => {
  const [mode, setMode] = useState<"shap" | "perm">("shap");
  const rows = [...report.primary_importance].sort((a, b) =>
    mode === "shap"
      ? b.mean_abs_shap - a.mean_abs_shap
      : b.permutation_importance - a.permutation_importance
  );
  const maxVal = Math.max(
    0.001,
    ...rows.map((r) =>
      mode === "shap" ? r.mean_abs_shap : Math.max(0, r.permutation_importance)
    )
  );

  return (
    <div className="ii-viz-card">
      <div className="ii-sub-header">
        <span className="ii-viz-title">
          Global Importance ({report.best_model_name})
        </span>
        <div className="ii-mini-tabs">
          <button
            type="button"
            className={mode === "shap" ? "active" : ""}
            onClick={() => setMode("shap")}
          >
            Mean |SHAP|
          </button>
          <button
            type="button"
            className={mode === "perm" ? "active" : ""}
            onClick={() => setMode("perm")}
          >
            Permutation
          </button>
        </div>
      </div>

      <div className="ii-bar-list">
        {rows.slice(0, 10).map((r) => {
          const val =
            mode === "shap"
              ? r.mean_abs_shap
              : Math.max(0, r.permutation_importance);
          return (
            <div key={r.feature} className="ii-bar-row">
              <div className="ii-bar-meta">
                <span>{r.label}</span>
                <span>{val.toFixed(4)}</span>
              </div>
              <div className="ii-bar-track">
                <div
                  className="ii-bar-fill"
                  style={{ width: `${(val / maxVal) * 100}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="ii-muted-note">{report.note}</div>
    </div>
  );
};

export const LocalExplanationViz = ({
  explanation,
}: {
  explanation: LocalExplanation;
}) => {
  const maxAbs = Math.max(
    0.01,
    ...explanation.contributions.map((c) => c.abs_shap)
  );

  return (
    <div className="ii-viz-card">
      <div className="ii-viz-title">
        Local {explanation.method} Breakdown
      </div>
      <div className="ii-bar-list">
        {explanation.contributions.map((c) => (
          <div key={c.feature} className="ii-bar-row">
            <div className="ii-bar-meta">
              <span>
                {c.label}: <em>{String(c.value)}</em>
                {c.is_sensitive ? " *" : ""}
              </span>
              <span
                className={
                  c.shap_value >= 0 ? "ii-pos-txt" : "ii-neg-txt"
                }
              >
                {c.shap_value >= 0 ? "+" : ""}
                {c.shap_value.toFixed(4)}
              </span>
            </div>
            <div className="ii-bar-track">
              <div
                className={`ii-bar-fill ${
                  c.shap_value >= 0 ? "is-pos" : "is-neg"
                }`}
                style={{ width: `${(c.abs_shap / maxAbs) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="ii-muted-note">{explanation.ethical_note}</div>
    </div>
  );
};

export const PredictionResultCard = ({
  prediction,
  explanation,
}: {
  prediction: PredictionResult;
  explanation?: LocalExplanation | null;
}) => {
  const isHigh = prediction.predicted_income === ">50K";
  return (
    <div className="ii-viz-card">
      <div className="ii-pred-header">
        <div>
          <div className="ii-sub-label">{prediction.model_name}</div>
          <div className={`ii-pred-class ${isHigh ? "is-high" : "is-low"}`}>
            Predicted: {prediction.predicted_income}
          </div>
        </div>
        <div className="ii-prob-pill">
          <span>Calibrated P(&gt;50K)</span>
          <strong>{pct(prediction.probability_gt_50k)}</strong>
        </div>
      </div>

      <div className="ii-prob-meter">
        <div
          className="ii-prob-fill"
          style={{ width: `${prediction.probability_gt_50k * 100}%` }}
        />
        <div className="ii-prob-band" title="Uncertain Zone [35%, 65%]" />
      </div>

      <div className="ii-cal-row">
        <span>Calibration: {prediction.calibration.method}</span>
        <span>Brier: {prediction.calibration.brier_score.toFixed(4)}</span>
        <span>ECE: {prediction.calibration.ece.toFixed(4)}</span>
      </div>

      {prediction.uncertainty.is_uncertain ? (
        <div className="ii-alert is-uncertain">
          <strong>Uncertain Prediction — Flagged for Human Review</strong>
          <p>{prediction.uncertainty.reason}</p>
        </div>
      ) : (
        <div className="ii-muted-note">{prediction.uncertainty.reason}</div>
      )}

      <div className="ii-muted-note">{prediction.disclaimer}</div>

      {explanation && <LocalExplanationViz explanation={explanation} />}
    </div>
  );
};

export const FairnessReportViz = ({ report }: { report: FairnessReport }) => {
  const [attr, setAttr] = useState<"sex" | "race">("sex");
  const modelKeys = Object.keys(report.by_model);
  const [selectedModel, setSelectedModel] = useState(
    modelKeys.includes(report.best_model) ? report.best_model : modelKeys[0]
  );

  const activeAttrReport = report.by_model[selectedModel][attr];

  return (
    <div className="ii-viz-card">
      <div className="ii-sub-header">
        <span className="ii-viz-title">Fairness Audit ({report.evaluated_on})</span>
        <div className="ii-mini-tabs">
          <button
            type="button"
            className={attr === "sex" ? "active" : ""}
            onClick={() => setAttr("sex")}
          >
            Sex
          </button>
          <button
            type="button"
            className={attr === "race" ? "active" : ""}
            onClick={() => setAttr("race")}
          >
            Race
          </button>
        </div>
      </div>

      <div className="ii-mini-tabs ii-model-pills">
        {modelKeys.map((k) => (
          <button
            key={k}
            type="button"
            className={selectedModel === k ? "active" : ""}
            onClick={() => setSelectedModel(k)}
          >
            {k.replace("_", " ")}
          </button>
        ))}
      </div>

      <div className="ii-stat-grid">
        <div className="ii-stat-box">
          <span className="ii-stat-label">Demographic Parity Diff</span>
          <strong className="ii-stat-val">
            {activeAttrReport.demographic_parity_difference.toFixed(3)}
          </strong>
        </div>
        <div className="ii-stat-box">
          <span className="ii-stat-label">Equal Opportunity Diff</span>
          <strong className="ii-stat-val">
            {activeAttrReport.equal_opportunity_difference.toFixed(3)}
          </strong>
        </div>
      </div>

      <div className="ii-table-wrap">
        <table className="ii-table">
          <thead>
            <tr>
              <th>Group</th>
              <th>N</th>
              <th>Sel Rate</th>
              <th>TPR</th>
              <th>FPR</th>
              <th>FNR</th>
              <th>Prec</th>
            </tr>
          </thead>
          <tbody>
            {activeAttrReport.groups.map((g) => (
              <tr key={g.group}>
                <td>{g.group}</td>
                <td>{g.count.toLocaleString()}</td>
                <td>{pct(g.selection_rate)}</td>
                <td>{pct(g.true_positive_rate)}</td>
                <td>{pct(g.false_positive_rate)}</td>
                <td>{pct(g.false_negative_rate)}</td>
                <td>{pct(g.precision)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ii-muted-note">{report.ethical_policy}</div>
      <ul className="ii-bullet-list">
        {report.limitations.slice(0, 3).map((lim, i) => (
          <li key={i}>{lim}</li>
        ))}
      </ul>
    </div>
  );
};
