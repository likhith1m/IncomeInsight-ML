import { useEffect, useState } from "react";
import { api } from "../../IncomeInsight/api";
import type {
  DatasetDistribution,
  DatasetOverview,
  DatasetPreviewResponse,
} from "../../IncomeInsight/types";
import {
  DoughnutChart,
  EmptyAwaitingState,
  GroupedBarChart,
} from "../DashboardCharts";

interface DatasetAnalysisPageProps {
  overview: DatasetOverview | null;
  distribution: DatasetDistribution | null;
  onRetry: () => void;
}

const DatasetAnalysisPage = ({
  overview,
  distribution,
  onRetry,
}: DatasetAnalysisPageProps) => {
  const [preview, setPreview] = useState<DatasetPreviewResponse | null>(null);
  const [incomeFilter, setIncomeFilter] = useState<"all" | "<=50K" | ">50K">("all");
  const [offset, setOffset] = useState(0);
  const [distTab, setDistTab] = useState<"sex" | "race" | "education" | "age">("sex");

  useEffect(() => {
    if (!overview) return;
    let active = true;
    api
      .datasetPreview(10, offset, incomeFilter)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {
        if (active) setPreview(null);
      });
    return () => {
      active = false;
    };
  }, [overview, offset, incomeFilter]);

  if (!overview || !distribution) {
    return (
      <EmptyAwaitingState
        title="Dataset analytics unavailable"
        message="Connect the FastAPI backend to explore the UCI Adult Census Income dataset."
        onRetry={onRetry}
      />
    );
  }

  const activeGroups =
    distTab === "sex"
      ? distribution.by_sex
      : distTab === "race"
      ? distribution.by_race
      : distTab === "education"
      ? distribution.by_education
      : distribution.by_age_group;

  return (
    <>
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">{overview.dataset_name}</h3>
            <p className="dash-card-desc">
              Source archive: {overview.archive_files.join(", ")} • Binary target{" "}
              <code>income</code> (&gt;$50K vs &le;$50K).
            </p>
          </div>
          <span className="dash-badge is-green">Verified from adult.zip</span>
        </div>

        <div className="dash-kpi-grid">
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">adult.data (Train Archive)</span>
            <strong className="dash-kpi-value">
              {overview.raw_records.adult_data.toLocaleString()}
            </strong>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">adult.test (Test Archive)</span>
            <strong className="dash-kpi-value">
              {overview.raw_records.adult_test.toLocaleString()}
            </strong>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Raw Columns / Modelling</span>
            <strong className="dash-kpi-value">
              {overview.shape.raw_columns} / {overview.shape.modelling_features}
            </strong>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Unique Records</span>
            <strong className="dash-kpi-value">
              {overview.raw_records.unique_records.toLocaleString()}
            </strong>
          </div>
        </div>
      </div>

      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Income Class Distribution</h3>
              <p className="dash-card-desc">
                Class imbalance across the deduplicated census population.
              </p>
            </div>
          </div>
          <DoughnutChart
            slices={distribution.target_distribution.map((d) => ({
              label: d.label,
              value: d.count,
              percentage: d.percentage,
              color: d.label === ">50K" ? "#fb8dff" : "#8b5cf6",
            }))}
          />
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">&gt;$50K Rate by Attribute</h3>
              <p className="dash-card-desc">
                Observed census income distribution across demographic and education groups.
              </p>
            </div>
            <div className="dash-pill-group">
              {(["sex", "race", "education", "age"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`dash-pill-btn ${distTab === t ? "active" : ""}`}
                  onClick={() => setDistTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <GroupedBarChart
            categories={activeGroups.slice(0, 6).map((g) =>
              g.group.length > 13 ? `${g.group.slice(0, 12)}…` : g.group
            )}
            series={[
              {
                name: ">50K Rate",
                color: "#c2a4ff",
                values: activeGroups.slice(0, 6).map((g) => g.gt_50k_percent / 100),
              },
            ]}
          />
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Numerical Statistical Summary</h3>
            <p className="dash-card-desc">
              Distribution quartiles, standard deviation, and IQR outlier analysis for continuous attributes.
            </p>
          </div>
        </div>
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Attribute</th>
                <th>Min</th>
                <th>Q1</th>
                <th>Median</th>
                <th>Mean</th>
                <th>Std</th>
                <th>Q3</th>
                <th>Max</th>
                <th>IQR Outliers</th>
              </tr>
            </thead>
            <tbody>
              {distribution.outlier_analysis.map((o) => (
                <tr key={o.feature}>
                  <td>
                    <strong>{o.feature}</strong>
                  </td>
                  <td>{o.min}</td>
                  <td>{o.q1}</td>
                  <td>{o.median}</td>
                  <td>{o.mean}</td>
                  <td>{o.std ?? "—"}</td>
                  <td>{o.q3}</td>
                  <td>{o.max.toLocaleString()}</td>
                  <td>
                    {o.iqr_outlier_count.toLocaleString()} ({o.iqr_outlier_percent}%)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {distribution.categorical_summary && (
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Categorical Attributes Summary</h3>
              <p className="dash-card-desc">
                Cardinality, dominant category, and raw missing marker counts.
              </p>
            </div>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Attribute</th>
                  <th>Unique Values</th>
                  <th>Most Frequent</th>
                  <th>Top Count</th>
                  <th>Raw &apos;?&apos; Missing</th>
                </tr>
              </thead>
              <tbody>
                {distribution.categorical_summary.map((c) => (
                  <tr key={c.feature}>
                    <td>
                      <strong>{c.feature}</strong>
                    </td>
                    <td>{c.unique_count}</td>
                    <td>{c.top_category}</td>
                    <td>
                      {c.top_count.toLocaleString()} ({c.top_percent}%)
                    </td>
                    <td>{c.missing_in_raw.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Dataset Preview Table</h3>
            <p className="dash-card-desc">
              Live sample records streamed from <code>adult.zip</code>.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <div className="dash-pill-group">
              {(["all", "<=50K", ">50K"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`dash-pill-btn ${incomeFilter === f ? "active" : ""}`}
                  onClick={() => {
                    setOffset(0);
                    setIncomeFilter(f);
                  }}
                >
                  {f === "all" ? "All" : f}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="dash-ghost-btn"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - 10))}
            >
              Prev
            </button>
            <button
              type="button"
              className="dash-ghost-btn"
              disabled={!preview || offset + 10 >= preview.total_preview_pool}
              onClick={() => setOffset((o) => o + 10)}
            >
              Next
            </button>
          </div>
        </div>

        {preview ? (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Age</th>
                  <th>Workclass</th>
                  <th>Education</th>
                  <th>Marital Status</th>
                  <th>Occupation</th>
                  <th>Relationship</th>
                  <th>Race</th>
                  <th>Sex</th>
                  <th>Cap Gain</th>
                  <th>Hrs/Wk</th>
                  <th>Country</th>
                  <th>Income</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row, idx) => (
                  <tr key={idx}>
                    <td>{row.age}</td>
                    <td>{row.workclass}</td>
                    <td>{row.education}</td>
                    <td>{row.marital_status}</td>
                    <td>{row.occupation}</td>
                    <td>{row.relationship}</td>
                    <td>{row.race}</td>
                    <td>{row.sex}</td>
                    <td>{row.capital_gain}</td>
                    <td>{row.hours_per_week}</td>
                    <td>{row.native_country}</td>
                    <td>
                      <span
                        className={`dash-badge ${
                          row.income === ">50K" ? "is-pink" : ""
                        }`}
                      >
                        {row.income}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyAwaitingState
            title="Preview unavailable"
            message="Unable to fetch dataset sample rows."
          />
        )}
      </div>
    </>
  );
};

export default DatasetAnalysisPage;
