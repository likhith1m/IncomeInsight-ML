import { useState } from "react";
import { api } from "../../IncomeInsight/api";
import PredictionForm from "../../IncomeInsight/PredictionForm";
import type {
  FeatureSchema,
  PredictionInput,
  SessionHistoryItem,
} from "../../IncomeInsight/types";
import { PredictionResultCard } from "../../IncomeInsight/Visualizations";
import { EmptyAwaitingState } from "../DashboardCharts";

interface IncomePredictionPageProps {
  schema: FeatureSchema | null;
  isConnected: boolean;
  history: SessionHistoryItem[];
  onNewPrediction: (item: SessionHistoryItem) => void;
  onRetry: () => void;
}

const IncomePredictionPage = ({
  schema,
  isConnected,
  history,
  onNewPrediction,
  onRetry,
}: IncomePredictionPageProps) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<SessionHistoryItem | null>(
    history[0] || null
  );

  if (!isConnected || !schema) {
    return (
      <EmptyAwaitingState
        title="Prediction pipeline unavailable"
        message="Connect the FastAPI backend to validate inputs against the census schema and run live predictions."
        onRetry={onRetry}
      />
    );
  }

  const handlePredict = async (input: PredictionInput) => {
    setIsSubmitting(true);
    setError(null);
    try {
      const [prediction, explanation] = await Promise.all([
        api.predict(input),
        api.explain(input, 10),
      ]);
      const item: SessionHistoryItem = {
        id: `pred-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        input,
        prediction,
        explanation,
      };
      setActiveResult(item);
      onNewPrediction(item);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Prediction request failed."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="dash-grid-2">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Predict Income Profile</h3>
              <p className="dash-card-desc">
                Enter the 12 validated UCI Adult attributes (excluding{" "}
                <code>fnlwgt</code> and redundant <code>education_num</code>).
              </p>
            </div>
          </div>

          {error && (
            <div className="dash-note-box is-warn">
              <strong>Validation / API Error:</strong> {error}
            </div>
          )}

          <PredictionForm
            schema={schema}
            isSubmitting={isSubmitting}
            onSubmit={(input) => void handlePredict(input)}
          />
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">
                Prediction, Calibration &amp; SHAP Explanation
              </h3>
              <p className="dash-card-desc">
                Live model inference, calibrated probability, uncertainty check, and
                feature attributions.
              </p>
            </div>
          </div>

          {activeResult ? (
            <PredictionResultCard
              prediction={activeResult.prediction}
              explanation={activeResult.explanation}
            />
          ) : (
            <EmptyAwaitingState
              title="No prediction submitted yet"
              message="Fill out the 12 attributes or select a preset and click Predict & Explain Income."
            />
          )}
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">
              Session Prediction History ({history.length})
            </h3>
            <p className="dash-card-desc">
              Click any previous run to inspect its calibrated probability and SHAP drivers.
            </p>
          </div>
        </div>
        {history.length === 0 ? (
          <div className="ii-muted-note">
            No predictions recorded in this session yet.
          </div>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Profile Summary</th>
                  <th>Model</th>
                  <th>Prediction</th>
                  <th>Calibrated P(&gt;50K)</th>
                  <th>Uncertainty</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr
                    key={item.id}
                    className={
                      activeResult?.id === item.id ? "is-highlight" : ""
                    }
                    style={{ cursor: "pointer" }}
                    onClick={() => setActiveResult(item)}
                  >
                    <td>{item.timestamp}</td>
                    <td>
                      {item.input.age}y, {item.input.sex}, {item.input.education},{" "}
                      {item.input.occupation}
                    </td>
                    <td>{item.prediction.model_name}</td>
                    <td>
                      <span
                        className={`dash-badge ${
                          item.prediction.predicted_income === ">50K"
                            ? "is-pink"
                            : ""
                        }`}
                      >
                        {item.prediction.predicted_income}
                      </span>
                    </td>
                    <td>{(item.prediction.probability_gt_50k * 100).toFixed(1)}%</td>
                    <td>
                      {item.prediction.uncertainty.is_uncertain ? (
                        <span className="dash-badge is-amber">Review</span>
                      ) : (
                        <span className="dash-badge is-green">Clear</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
};

export default IncomePredictionPage;
