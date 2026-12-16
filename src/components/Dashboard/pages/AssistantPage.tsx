import { FormEvent, useEffect, useRef, useState } from "react";
import { FiSend } from "react-icons/fi";
import { api } from "../../IncomeInsight/api";
import type {
  DatasetDistribution,
  DatasetOverview,
  FairnessReport,
  GlobalImportanceReport,
  LocalExplanation,
  MissingValuesReport,
  ModelsMetricsSummary,
  OutlierRow,
  PredictionInput,
} from "../../IncomeInsight/types";
import {
  ConfusionMatrixViz,
  DatasetOverviewViz,
  FairnessReportViz,
  FeatureImportanceViz,
  LocalExplanationViz,
  MissingValuesViz,
  ModelComparisonViz,
} from "../../IncomeInsight/Visualizations";

interface AssistantMessage {
  id: string;
  role: "user" | "bot";
  text: string;
  visualizationType?: string | null;
  data?: Record<string, unknown> | null;
  suggestions?: string[];
}

interface AssistantPageProps {
  lastPredictionInput: PredictionInput | null;
  isConnected: boolean;
  onNavigatePredict: () => void;
}

const STARTER_PROMPTS = [
  "What is IncomeInsight?",
  "Explain the dataset",
  "What preprocessing was performed?",
  "Show model comparison",
  "Explain the confusion matrix",
  "What is SHAP?",
  "Compare fairness across groups",
  "Explain this prediction",
  "What are the limitations of this project?",
];

const AssistantPage = ({
  lastPredictionInput,
  isConnected,
  onNavigatePredict,
}: AssistantPageProps) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: "assistant-welcome",
      role: "bot",
      text: "Welcome to the IncomeInsight AI Assistant. Ask me any question about the UCI Adult Census dataset, cleaning, preprocessing, Logistic Regression / Decision Tree / Random Forest metrics, SHAP explanations, fairness disparities, or project limitations. All figures are queried directly from the FastAPI backend.",
      suggestions: STARTER_PROMPTS.slice(0, 6),
    },
  ]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: trimmed },
    ]);
    setIsSending(true);

    try {
      const res = await api.chat(trimmed, lastPredictionInput);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: "bot",
          text: res.reply,
          visualizationType: res.visualization_type,
          data: res.data,
          suggestions: res.suggestions,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Backend API unavailable.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "bot",
          text: `Backend is not reachable (${msg}). Start the FastAPI server on port 8000 and try again.`,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const renderInlineViz = (msg: AssistantMessage) => {
    const d = msg.data;
    if (!d) return null;
    switch (msg.visualizationType) {
      case "dataset_overview":
        return (
          <DatasetOverviewViz
            overview={d.overview as DatasetOverview}
            distribution={d.distribution as DatasetDistribution}
            missingValues={d.missing_values as MissingValuesReport}
          />
        );
      case "missing_values":
        return (
          <MissingValuesViz
            overview={d.overview as DatasetOverview}
            missingValues={d.missing_values as MissingValuesReport}
            outliers={d.outlier_analysis as OutlierRow[]}
          />
        );
      case "model_comparison":
        return (
          <ModelComparisonViz summary={d as unknown as ModelsMetricsSummary} />
        );
      case "confusion_matrix":
        return (
          <ConfusionMatrixViz
            bestModel={d.best_model as string}
            models={
              d.models as Record<
                string,
                {
                  name: string;
                  confusion_matrix: ModelsMetricsSummary["models"][string]["confusion_matrix"];
                  metrics: ModelsMetricsSummary["models"][string]["metrics"];
                }
              >
            }
          />
        );
      case "feature_importance":
        return (
          <FeatureImportanceViz
            report={d as unknown as GlobalImportanceReport}
          />
        );
      case "local_explanation":
        return (
          <LocalExplanationViz
            explanation={d as unknown as LocalExplanation}
          />
        );
      case "fairness_report":
        return <FairnessReportViz report={d as unknown as FairnessReport} />;
      case "prediction_form":
        return (
          <div className="dash-note-box">
            Ready to predict?{" "}
            <button
              type="button"
              className="dash-ghost-btn"
              style={{ marginLeft: 8 }}
              onClick={onNavigatePredict}
            >
              Open Income Prediction Page
            </button>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="dash-chat-shell">
      <div
        style={{
          padding: "10px 16px",
          borderBottom: "1px solid rgba(194,164,255,0.12)",
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          alignItems: "center",
        }}
      >
        <span className="ii-muted-note" style={{ marginRight: 4 }}>
          Topics:
        </span>
        {STARTER_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="dash-ghost-btn"
            style={{ padding: "4px 9px", fontSize: 11.5 }}
            disabled={!isConnected || isSending}
            onClick={() => void sendMessage(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <div className="dash-chat-feed" ref={feedRef}>
        {messages.map((msg) => (
          <div key={msg.id} className="ii-msg">
            <div className={msg.role === "user" ? "ii-msg-user" : "ii-msg-bot"}>
              {msg.text}
            </div>
            {renderInlineViz(msg)}
            {msg.suggestions && msg.suggestions.length > 0 && (
              <div className="ii-suggestions">
                {msg.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      if (
                        s === "Predict income" ||
                        s === "Predict another profile"
                      ) {
                        onNavigatePredict();
                      } else {
                        void sendMessage(s);
                      }
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {isSending && (
          <div className="ii-msg-bot">Querying IncomeInsight backend...</div>
        )}
      </div>

      <form className="dash-chat-inputbar" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder={
            isConnected
              ? "Ask about dataset, cleaning, preprocessing, models, SHAP, fairness..."
              : "Backend offline — connect FastAPI on port 8000 to chat"
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!isConnected || isSending}
        />
        <button
          type="submit"
          className="dash-action-btn"
          disabled={!isConnected || !input.trim() || isSending}
        >
          <FiSend size={14} />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
};

export default AssistantPage;
