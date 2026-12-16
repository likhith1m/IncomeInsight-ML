import type {
  DatasetOverview,
  ModelsStatusResponse,
} from "../../IncomeInsight/types";
import { EmptyAwaitingState } from "../DashboardCharts";

interface DataPreprocessingPageProps {
  overview: DatasetOverview | null;
  modelStatus: ModelsStatusResponse | null;
  onRetry: () => void;
}

const DataPreprocessingPage = ({
  overview,
  modelStatus,
  onRetry,
}: DataPreprocessingPageProps) => {
  if (!overview) {
    return (
      <EmptyAwaitingState
        title="Preprocessing pipeline status unavailable"
        message="Connect the backend to inspect feature transformations and train/test split status."
        onRetry={onRetry}
      />
    );
  }

  return (
    <>
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Leakage-Free Preprocessing Workflow</h3>
            <p className="dash-card-desc">
              Every transformation is encapsulated inside a scikit-learn{" "}
              <code>ColumnTransformer</code> fitted exclusively on training folds.
            </p>
          </div>
          <span className="dash-badge is-green">
            {modelStatus
              ? `Active • ${modelStatus.encoded_feature_count} Encoded Features`
              : "Schema Ready"}
          </span>
        </div>

        <div className="dash-flow">
          <div className="dash-flow-step">
            <span className="dash-flow-num">Step 01</span>
            <strong>Archive Ingestion</strong>
            <p>
              Read <code>adult.data</code> + <code>adult.test</code> from{" "}
              <code>adult.zip</code>, strip whitespace and trailing target periods.
            </p>
          </div>
          <div className="dash-flow-step">
            <span className="dash-flow-num">Step 02</span>
            <strong>Deduplication &amp; Drop</strong>
            <p>
              Remove {overview.raw_records.duplicates_detected} exact duplicates;
              exclude <code>fnlwgt</code> &amp; <code>education_num</code>.
            </p>
          </div>
          <div className="dash-flow-step">
            <span className="dash-flow-num">Step 03</span>
            <strong>Stratified Split</strong>
            <p>
              80/20 stratified train/test split ({overview.splits.test_rows.toLocaleString()}{" "}
              test) + 15% calibration fold ({overview.splits.calibration_rows.toLocaleString()}).
            </p>
          </div>
          <div className="dash-flow-step">
            <span className="dash-flow-num">Step 04</span>
            <strong>Numeric Pipeline</strong>
            <p>
              Median <code>SimpleImputer</code> + <code>StandardScaler</code> on{" "}
              {overview.shape.numerical_features} numeric attributes.
            </p>
          </div>
          <div className="dash-flow-step">
            <span className="dash-flow-num">Step 05</span>
            <strong>Categorical Pipeline</strong>
            <p>
              Constant <code>&apos;Unknown&apos;</code> imputer + dense{" "}
              <code>OneHotEncoder</code> on {overview.shape.categorical_features}{" "}
              categoricals.
            </p>
          </div>
          <div className="dash-flow-step">
            <span className="dash-flow-num">Step 06</span>
            <strong>Model Tensor</strong>
            <p>
              Outputs{" "}
              {modelStatus ? modelStatus.encoded_feature_count : "encoded"}{" "}
              reproducible features for training, calibration &amp; SHAP.
            </p>
          </div>
        </div>
      </div>

      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Numerical Feature Handling &amp; Scaling</h3>
              <p className="dash-card-desc">
                Continuous features are standardized using training mean and variance only.
              </p>
            </div>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Range</th>
                  <th>Median</th>
                  <th>Mean</th>
                  <th>Transformer</th>
                </tr>
              </thead>
              <tbody>
                {overview.feature_schema.numerical_features.map((feat) => {
                  const b = overview.feature_schema.numeric_bounds[feat];
                  return (
                    <tr key={feat}>
                      <td>
                        <strong>{feat}</strong>
                      </td>
                      <td>
                        {b.min} – {b.max.toLocaleString()}
                      </td>
                      <td>{b.median}</td>
                      <td>{b.mean}</td>
                      <td>Median Imputer + StandardScaler</td>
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
              <h3 className="dash-card-title">Categorical Encoding &amp; Feature Selection</h3>
              <p className="dash-card-desc">
                One-hot encoding with unknown-category safety and leakage exclusions.
              </p>
            </div>
          </div>
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Categories</th>
                  <th>Missing Policy</th>
                </tr>
              </thead>
              <tbody>
                {overview.feature_schema.categorical_features.map((feat) => (
                  <tr key={feat}>
                    <td>
                      <strong>{feat}</strong>
                    </td>
                    <td>{overview.feature_schema.categories[feat]?.length || 0} levels</td>
                    <td>Constant &apos;Unknown&apos; + OneHotEncoder</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="dash-note-box">
            <strong>Feature Selection Rationale:</strong>{" "}
            {Object.entries(overview.excluded_features)
              .map(([k, v]) => `${k}: ${v}`)
              .join(" | ")}
          </div>
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Data Splitting &amp; Reproducibility</h3>
            <p className="dash-card-desc">{overview.splits.strategy}</p>
          </div>
        </div>
        <div className="dash-kpi-grid">
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Train Fit Fold</span>
            <strong className="dash-kpi-value">
              {overview.splits.train_fit_rows.toLocaleString()}
            </strong>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Calibration Fold</span>
            <strong className="dash-kpi-value">
              {overview.splits.calibration_rows.toLocaleString()}
            </strong>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Held-Out Test Set</span>
            <strong className="dash-kpi-value">
              {overview.splits.test_rows.toLocaleString()}
            </strong>
          </div>
          <div className="dash-kpi-card">
            <span className="dash-kpi-head">Pipeline Status</span>
            <strong className="dash-kpi-value">
              {modelStatus ? "Fitted & Saved" : "Unfitted"}
            </strong>
          </div>
        </div>
      </div>
    </>
  );
};

export default DataPreprocessingPage;
