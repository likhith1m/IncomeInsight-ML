import { useState } from "react";
import { FiCheckCircle, FiCpu, FiPlay } from "react-icons/fi";
import { api } from "../../IncomeInsight/api";
import type { ModelsStatusResponse } from "../../IncomeInsight/types";
import { EmptyAwaitingState } from "../DashboardCharts";

interface ModelTrainingPageProps {
  modelStatus: ModelsStatusResponse | null;
  isConnected: boolean;
  onTrained: () => Promise<void>;
  onRetry: () => void;
}

const ModelTrainingPage = ({
  modelStatus,
  isConnected,
  onTrained,
  onRetry,
}: ModelTrainingPageProps) => {
  const [isTraining, setIsTraining] = useState(false);
  const [trainProgress, setTrainProgress] = useState<string | null>(null);
  const [trainError, setTrainError] = useState<string | null>(null);

  const handleTrain = async () => {
    if (!isConnected || isTraining) return;
    setIsTraining(true);
    setTrainError(null);
    setTrainProgress(
      "Running scikit-learn pipelines, calibration folds, permutation importance, SHAP, and fairness evaluation..."
    );
    try {
      const res = await api.trainModels();
      setTrainProgress(
        `Training completed at ${new Date(res.generated_at).toLocaleTimeString()}. Best model: ${res.best_model_name}.`
      );
      await onTrained();
    } catch (err) {
      setTrainError(
        err instanceof Error ? err.message : "Model training failed."
      );
      setTrainProgress(null);
    } finally {
      setIsTraining(false);
    }
  };

  return (
    <>
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Model Training &amp; Persistence</h3>
            <p className="dash-card-desc">
              Trains three reproducible scikit-learn pipelines with held-out
              calibration folds and persists `.joblib` artifacts to{" "}
              <code>backend/models/</code>.
            </p>
          </div>
          <button
            type="button"
            className="dash-action-btn"
            disabled={!isConnected || isTraining}
            onClick={() => void handleTrain()}
          >
            <FiPlay size={14} />
            <span>
              {isTraining
                ? "Training Pipelines..."
                : modelStatus
                ? "Retrain All Models"
                : "Train Models"}
            </span>
          </button>
        </div>

        {trainProgress && (
          <div className="dash-note-box">
            <strong>Status:</strong> {trainProgress}
          </div>
        )}
        {trainError && (
          <div className="dash-note-box is-warn">
            <strong>Training Error:</strong> {trainError}
          </div>
        )}

        {modelStatus ? (
          <div className="dash-kpi-grid">
            <div className="dash-kpi-card">
              <span className="dash-kpi-head">Pipeline State</span>
              <strong className="dash-kpi-value" style={{ textTransform: "capitalize" }}>
                {modelStatus.status}
              </strong>
              <span className="dash-kpi-sub">
                Updated {new Date(modelStatus.generated_at).toLocaleString()}
              </span>
            </div>
            <div className="dash-kpi-card">
              <span className="dash-kpi-head">Best Model</span>
              <strong className="dash-kpi-value" style={{ fontSize: 17 }}>
                {modelStatus.best_model_name}
              </strong>
              <span className="dash-kpi-sub">Selected by held-out ROC-AUC</span>
            </div>
            <div className="dash-kpi-card">
              <span className="dash-kpi-head">Encoded Dimensions</span>
              <strong className="dash-kpi-value">
                {modelStatus.encoded_feature_count}
              </strong>
              <span className="dash-kpi-sub">StandardScaler + OneHotEncoder</span>
            </div>
            <div className="dash-kpi-card">
              <span className="dash-kpi-head">Train / Cal / Test</span>
              <strong className="dash-kpi-value" style={{ fontSize: 16 }}>
                {modelStatus.dataset_rows.train_fit.toLocaleString()} /{" "}
                {modelStatus.dataset_rows.calibration.toLocaleString()} /{" "}
                {modelStatus.dataset_rows.test_held_out.toLocaleString()}
              </strong>
              <span className="dash-kpi-sub">Stratified split (random_state=42)</span>
            </div>
          </div>
        ) : (
          <EmptyAwaitingState
            title="Awaiting model training"
            message={
              isConnected
                ? "Click Train Models above to train Logistic Regression, Decision Tree, and Random Forest."
                : "Connect the FastAPI backend before starting model training."
            }
            onRetry={onRetry}
          />
        )}
      </div>

      {modelStatus && (
        <div className="dash-grid-3">
          {modelStatus.models.map((m) => (
            <div key={m.key} className="dash-card">
              <div className="dash-card-header">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <FiCpu size={16} color="#c2a4ff" />
                  <h3 className="dash-card-title">{m.name}</h3>
                </div>
                {m.is_best && <span className="dash-badge is-pink">Best</span>}
              </div>

              <p className="dash-card-desc">{m.description}</p>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className="dash-badge is-green">
                  <FiCheckCircle size={11} />
                  {m.trained ? "Saved" : "Not Saved"}
                </span>
                <span className="dash-badge">
                  Calibration: {m.calibration_method}
                </span>
                <span className="dash-badge">{m.artifact_size_kb} KB</span>
              </div>

              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Hyperparameter</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(m.hyperparameters).map(([hp, val]) => (
                      <tr key={hp}>
                        <td>{hp}</td>
                        <td>{String(val)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ii-muted-note">
                Artifact: <code>backend/models/{m.saved_artifact}</code> • Held-out
                ROC-AUC: <strong>{m.metrics.roc_auc.toFixed(4)}</strong>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default ModelTrainingPage;
