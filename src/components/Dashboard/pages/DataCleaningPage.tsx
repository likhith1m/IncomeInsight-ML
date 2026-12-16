import type { DatasetCleaningReport } from "../../IncomeInsight/types";
import { EmptyAwaitingState } from "../DashboardCharts";

interface DataCleaningPageProps {
  cleaning: DatasetCleaningReport | null;
  onRetry: () => void;
}

const DataCleaningPage = ({ cleaning, onRetry }: DataCleaningPageProps) => {
  if (!cleaning) {
    return (
      <EmptyAwaitingState
        title="Awaiting backend cleaning confirmation"
        message="Data cleaning metrics are only displayed once verified by the connected FastAPI backend."
        onRetry={onRetry}
      />
    );
  }

  const missingCols = cleaning.missing_values.columns;
  const maxMissing = Math.max(1, ...missingCols.map((c) => c.missing_count));

  return (
    <>
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card">
          <span className="dash-kpi-head">Cleaning Verification</span>
          <strong className="dash-kpi-value" style={{ textTransform: "capitalize" }}>
            {cleaning.status}
          </strong>
          <span className="dash-kpi-sub">Confirmed by backend pipeline</span>
        </div>

        <div className="dash-kpi-card">
          <span className="dash-kpi-head">Before Cleaning (Raw)</span>
          <strong className="dash-kpi-value">
            {cleaning.before.total_rows.toLocaleString()}
          </strong>
          <span className="dash-kpi-sub">
            {cleaning.before.duplicate_rows} duplicates •{" "}
            {cleaning.before.missing_marker_cells.toLocaleString()} &apos;?&apos; cells
          </span>
        </div>

        <div className="dash-kpi-card">
          <span className="dash-kpi-head">After Cleaning (Unique)</span>
          <strong className="dash-kpi-value">
            {cleaning.after.total_rows.toLocaleString()}
          </strong>
          <span className="dash-kpi-sub">
            0 duplicates • 0 unresolved NaNs in pipeline
          </span>
        </div>

        <div className="dash-kpi-card">
          <span className="dash-kpi-head">Rows With &apos;?&apos; Markers</span>
          <strong className="dash-kpi-value">
            {cleaning.before.rows_with_missing_markers.toLocaleString()}
          </strong>
          <span className="dash-kpi-sub">
            {cleaning.missing_values.records_with_any_missing_percent}% of raw records
          </span>
        </div>
      </div>

      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Missing Values Across Columns</h3>
              <p className="dash-card-desc">
                Counts of &apos;?&apos; sentinel values detected across the 48,842 raw records.
              </p>
            </div>
          </div>

          <div className="ii-bar-list">
            {missingCols.map((col) => (
              <div key={col.column} className="ii-bar-row">
                <div className="ii-bar-meta">
                  <span>
                    <strong>{col.column}</strong>
                  </span>
                  <span>
                    {col.missing_count.toLocaleString()} ({col.missing_percent}%)
                  </span>
                </div>
                <div className="ii-bar-track" style={{ height: 10 }}>
                  <div
                    className="ii-bar-fill is-pink"
                    style={{ width: `${(col.missing_count / maxMissing) * 100}%` }}
                  />
                </div>
                <div className="ii-muted-note">{col.handling}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Before vs After Cleaning Summary</h3>
              <p className="dash-card-desc">
                Exact record counts and leakage-prevention guarantees.
              </p>
            </div>
          </div>

          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Before Cleaning</th>
                  <th>After Cleaning</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Total Records</td>
                  <td>{cleaning.before.total_rows.toLocaleString()}</td>
                  <td>{cleaning.after.total_rows.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Exact Duplicate Rows</td>
                  <td>{cleaning.before.duplicate_rows}</td>
                  <td>{cleaning.after.duplicate_rows}</td>
                </tr>
                <tr>
                  <td>Unresolved Missing Cells</td>
                  <td>{cleaning.before.missing_marker_cells.toLocaleString()} (&apos;?&apos;)</td>
                  <td>{cleaning.after.unresolved_missing_cells_in_pipeline} (Imputed in pipeline)</td>
                </tr>
                <tr>
                  <td>Columns / Features</td>
                  <td>{cleaning.before.raw_columns} raw</td>
                  <td>{cleaning.after.modelling_features} modelling</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">
              Inconsistent Values &amp; Anomaly Detection Log
            </h3>
            <p className="dash-card-desc">
              Issues identified directly while inspecting <code>adult.data</code> and{" "}
              <code>adult.test</code> inside <code>adult.zip</code>.
            </p>
          </div>
        </div>

        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Detected Issue</th>
                <th>Location</th>
                <th>Affected Count</th>
                <th>Resolution Applied</th>
              </tr>
            </thead>
            <tbody>
              {cleaning.inconsistencies_detected.map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <strong>{item.issue}</strong>
                  </td>
                  <td>{item.location}</td>
                  <td>{item.count.toLocaleString()}</td>
                  <td style={{ whiteSpace: "normal", minWidth: 260 }}>
                    {item.resolution}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default DataCleaningPage;
