import { useState } from "react";
import type { FairnessReport } from "../../IncomeInsight/types";
import { EmptyAwaitingState, GroupedBarChart } from "../DashboardCharts";

interface FairnessAnalysisPageProps {
  fairness: FairnessReport | null;
  onRetry: () => void;
}

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

const FairnessAnalysisPage = ({
  fairness,
  onRetry,
}: FairnessAnalysisPageProps) => {
  const [selectedModel, setSelectedModel] = useState<string>("best");
  const [attrTab, setAttrTab] = useState<"sex" | "race">("sex");

  if (!fairness) {
    return (
      <EmptyAwaitingState
        title="No fairness results available"
        message="Connect the FastAPI backend to load held-out demographic fairness metrics."
        onRetry={onRetry}
      />
    );
  }

  const activeModel =
    selectedModel === "best" || !fairness.by_model[selectedModel]
      ? fairness.best_model
      : selectedModel;
  const attrReport = fairness.by_model[activeModel][attrTab];

  return (
    <>
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">
              Group-Wise Fairness Evaluation ({fairness.evaluated_on})
            </h3>
            <p className="dash-card-desc">
              Evaluates Selection Rate, True Positive Rate, False Positive Rate,
              and False Negative Rate across protected demographic groups.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div className="dash-pill-group">
              <button
                type="button"
                className={`dash-pill-btn ${attrTab === "sex" ? "active" : ""}`}
                onClick={() => setAttrTab("sex")}
              >
                Sex
              </button>
              <button
                type="button"
                className={`dash-pill-btn ${attrTab === "race" ? "active" : ""}`}
                onClick={() => setAttrTab("race")}
              >
                Race
              </button>
            </div>
            <div className="dash-pill-group">
              {Object.keys(fairness.by_model).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`dash-pill-btn ${activeModel === k ? "active" : ""}`}
                  onClick={() => setSelectedModel(k)}
                >
                  {k.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="dash-kpi-grid">
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Demographic Parity Difference</span>
            <strong className="dash-kpi-value">
              {attrReport.demographic_parity_difference.toFixed(4)}
            </strong>
            <span className="dash-kpi-sub">
              Max minus min Selection Rate (groups &ge;{attrReport.stable_group_threshold})
            </span>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Equal Opportunity Difference</span>
            <strong className="dash-kpi-value">
              {attrReport.equal_opportunity_difference.toFixed(4)}
            </strong>
            <span className="dash-kpi-sub">Max minus min True Positive Rate (TPR)</span>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">False Positive Rate Difference</span>
            <strong className="dash-kpi-value">
              {attrReport.false_positive_rate_difference.toFixed(4)}
            </strong>
            <span className="dash-kpi-sub">Max minus min False Positive Rate (FPR)</span>
          </div>
        </div>
      </div>

      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">
                {attrTab === "sex" ? "Sex-Wise" : "Race-Wise"} Rate Comparison
              </h3>
              <p className="dash-card-desc">
                Comparison of Selection Rate, TPR, FPR, and FNR across groups.
              </p>
            </div>
          </div>
          <GroupedBarChart
            categories={attrReport.groups.map((g) =>
              g.group.length > 12 ? `${g.group.slice(0, 11)}…` : g.group
            )}
            series={[
              {
                name: "Selection Rate",
                color: "#c2a4ff",
                values: attrReport.groups.map((g) => g.selection_rate),
              },
              {
                name: "True Positive Rate",
                color: "#60a5fa",
                values: attrReport.groups.map((g) => g.true_positive_rate),
              },
              {
                name: "False Positive Rate",
                color: "#fb8dff",
                values: attrReport.groups.map((g) => g.false_positive_rate),
              },
              {
                name: "False Negative Rate",
                color: "#f59e0b",
                values: attrReport.groups.map((g) => g.false_negative_rate),
              },
            ]}
          />
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Detailed Group Metrics Table</h3>
              <p className="dash-card-desc">
                Empirical error and selection rates computed directly on held-out test records.
              </p>
            </div>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Group</th>
                  <th>Count</th>
                  <th>Actual &gt;50K</th>
                  <th>Sel Rate</th>
                  <th>TPR</th>
                  <th>FPR</th>
                  <th>FNR</th>
                  <th>Prec</th>
                  <th>Recall</th>
                </tr>
              </thead>
              <tbody>
                {attrReport.groups.map((g) => (
                  <tr key={g.group}>
                    <td>
                      <strong>{g.group}</strong>
                    </td>
                    <td>{g.count.toLocaleString()}</td>
                    <td>{pct(g.actual_gt_50k_rate)}</td>
                    <td>{pct(g.selection_rate)}</td>
                    <td>{pct(g.true_positive_rate)}</td>
                    <td>{pct(g.false_positive_rate)}</td>
                    <td>{pct(g.false_negative_rate)}</td>
                    <td>{pct(g.precision)}</td>
                    <td>{pct(g.recall)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">
              Fairness Interpretation &amp; Methodological Limitations
            </h3>
            <p className="dash-card-desc">{fairness.ethical_policy}</p>
          </div>
        </div>
        <div className="dash-note-box is-warn">
          <strong>Important Notice:</strong> Fairness metrics are diagnostic
          indicators of model behavior across historical data,{" "}
          <strong>not proof that a system is fair</strong>. Removing sensitive
          columns does not guarantee fairness, and predictions are never altered
          automatically by race or sex.
        </div>
        <ul className="ii-bullet-list">
          {fairness.limitations.map((lim, i) => (
            <li key={i}>{lim}</li>
          ))}
        </ul>
      </div>
    </>
  );
};

export default FairnessAnalysisPage;
