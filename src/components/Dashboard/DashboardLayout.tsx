import { ReactNode, useCallback, useEffect, useState } from "react";
import {
  FiActivity,
  FiArrowLeft,
  FiBarChart2,
  FiCpu,
  FiDatabase,
  FiEye,
  FiFilter,
  FiGrid,
  FiMenu,
  FiMessageSquare,
  FiRefreshCw,
  FiShield,
  FiSliders,
  FiX,
} from "react-icons/fi";
import { api } from "../IncomeInsight/api";
import "../IncomeInsight/IncomeInsight.css";
import type {
  DatasetCleaningReport,
  DatasetDistribution,
  DatasetOverview,
  FairnessReport,
  GlobalImportanceReport,
  HealthResponse,
  MissingValuesReport,
  ModelsMetricsSummary,
  ModelsStatusResponse,
  SessionHistoryItem,
} from "../IncomeInsight/types";
import "./Dashboard.css";
import AssistantPage from "./pages/AssistantPage";
import DataCleaningPage from "./pages/DataCleaningPage";
import DataPreprocessingPage from "./pages/DataPreprocessingPage";
import DatasetAnalysisPage from "./pages/DatasetAnalysisPage";
import ExplainableAIPage from "./pages/ExplainableAIPage";
import FairnessAnalysisPage from "./pages/FairnessAnalysisPage";
import IncomePredictionPage from "./pages/IncomePredictionPage";
import ModelEvaluationPage from "./pages/ModelEvaluationPage";
import ModelTrainingPage from "./pages/ModelTrainingPage";
import OverviewPage from "./pages/OverviewPage";

export type DashboardSectionId =
  | "overview"
  | "dataset"
  | "cleaning"
  | "preprocessing"
  | "training"
  | "evaluation"
  | "prediction"
  | "explainability"
  | "fairness"
  | "assistant";

interface NavItem {
  id: DashboardSectionId;
  label: string;
  subtitle: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    subtitle: "Executive KPIs & system summary",
    icon: <FiGrid size={16} />,
  },
  {
    id: "dataset",
    label: "Dataset Analysis",
    subtitle: "UCI Adult Census exploration & preview",
    icon: <FiDatabase size={16} />,
  },
  {
    id: "cleaning",
    label: "Data Cleaning",
    subtitle: "Missing markers, duplicates & anomalies",
    icon: <FiFilter size={16} />,
  },
  {
    id: "preprocessing",
    label: "Data Preprocessing",
    subtitle: "Feature pipelines, encoding & splits",
    icon: <FiSliders size={16} />,
  },
  {
    id: "training",
    label: "Model Training",
    subtitle: "LR, Decision Tree & Random Forest training",
    icon: <FiCpu size={16} />,
  },
  {
    id: "evaluation",
    label: "Model Evaluation",
    subtitle: "Metrics, ROC/PR curves & confusion matrices",
    icon: <FiBarChart2 size={16} />,
  },
  {
    id: "prediction",
    label: "Income Prediction",
    subtitle: "Calibrated inference & uncertainty checks",
    icon: <FiActivity size={16} />,
  },
  {
    id: "explainability",
    label: "Explainable AI",
    subtitle: "SHAP attributions & permutation importance",
    icon: <FiEye size={16} />,
  },
  {
    id: "fairness",
    label: "Fairness Analysis",
    subtitle: "Demographic parity & equal opportunity audit",
    icon: <FiShield size={16} />,
  },
  {
    id: "assistant",
    label: "AI Assistant",
    subtitle: "Conversational ML & fairness explorer",
    icon: <FiMessageSquare size={16} />,
  },
];

interface DashboardLayoutProps {
  onReturnHome: () => void;
}

const DashboardLayout = ({ onReturnHome }: DashboardLayoutProps) => {
  const [activeSection, setActiveSection] =
    useState<DashboardSectionId>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<DatasetOverview | null>(null);
  const [distribution, setDistribution] =
    useState<DatasetDistribution | null>(null);
  const [missingValues, setMissingValues] =
    useState<MissingValuesReport | null>(null);
  const [cleaning, setCleaning] = useState<DatasetCleaningReport | null>(null);
  const [metrics, setMetrics] = useState<ModelsMetricsSummary | null>(null);
  const [modelStatus, setModelStatus] = useState<ModelsStatusResponse | null>(
    null
  );
  const [importance, setImportance] =
    useState<GlobalImportanceReport | null>(null);
  const [fairness, setFairness] = useState<FairnessReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [history, setHistory] = useState<SessionHistoryItem[]>([]);

  const loadBackendData = useCallback(async () => {
    setIsLoading(true);
    setConnectionError(null);
    try {
      const h = await api.health();
      setHealth(h);

      const results = await Promise.allSettled([
        api.datasetOverview(),
        api.datasetDistribution(),
        api.datasetMissingValues(),
        api.datasetCleaning(),
        api.modelsMetrics(),
        api.modelsStatus(),
        api.globalExplain(),
        api.fairnessReport(),
      ]);

      setOverview(results[0].status === "fulfilled" ? results[0].value : null);
      setDistribution(
        results[1].status === "fulfilled" ? results[1].value : null
      );
      setMissingValues(
        results[2].status === "fulfilled" ? results[2].value : null
      );
      setCleaning(results[3].status === "fulfilled" ? results[3].value : null);
      setMetrics(results[4].status === "fulfilled" ? results[4].value : null);
      setModelStatus(
        results[5].status === "fulfilled" ? results[5].value : null
      );
      setImportance(
        results[6].status === "fulfilled" ? results[6].value : null
      );
      setFairness(results[7].status === "fulfilled" ? results[7].value : null);
    } catch (err) {
      setHealth(null);
      setOverview(null);
      setDistribution(null);
      setMissingValues(null);
      setCleaning(null);
      setMetrics(null);
      setModelStatus(null);
      setImportance(null);
      setFairness(null);
      setConnectionError(
        err instanceof Error
          ? err.message
          : "FastAPI backend unreachable on port 8000."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBackendData();
  }, [loadBackendData]);

  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0];
  const isConnected = health !== null;

  const selectSection = (id: DashboardSectionId) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="dash-shell">
      <div
        className={`dash-backdrop ${mobileMenuOpen ? "is-open" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      <aside
        className={`dash-sidebar ${mobileMenuOpen ? "is-mobile-open" : ""}`}
        aria-label="Dashboard Navigation"
      >
        <div className="dash-sidebar-brand">
          <div className="dash-brand-mark">II</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="dash-brand-name">IncomeInsight</div>
            <div className="dash-brand-tag">Fairness &amp; XAI Suite</div>
          </div>
          <button
            type="button"
            className="dash-menu-btn"
            aria-label="Close sidebar"
            onClick={() => setMobileMenuOpen(false)}
          >
            <FiX size={16} />
          </button>
        </div>

        <nav className="dash-nav-list">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`dash-nav-item ${
                activeSection === item.id ? "active" : ""
              }`}
              onClick={() => selectSection(item.id)}
            >
              <span className="dash-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="dash-sidebar-footer">
          <button
            type="button"
            className="dash-home-btn"
            onClick={onReturnHome}
          >
            <FiArrowLeft size={15} />
            <span>Back to 3D Robot</span>
          </button>
        </div>
      </aside>

      <div className="dash-main">
        <header className="dash-topbar">
          <div className="dash-topbar-left">
            <button
              type="button"
              className="dash-menu-btn"
              aria-label="Open sidebar"
              onClick={() => setMobileMenuOpen(true)}
            >
              <FiMenu size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 className="dash-page-title">{currentNav.label}</h1>
              <div className="dash-page-sub">{currentNav.subtitle}</div>
            </div>
          </div>

          <div className="dash-topbar-right">
            <button
              type="button"
              className="dash-ghost-btn"
              onClick={() => void loadBackendData()}
              title="Refresh live backend metrics"
            >
              <FiRefreshCw size={13} />
              <span className="dash-refresh-txt">
                {isLoading ? "Syncing..." : "Sync"}
              </span>
            </button>

            <div
              className={`dash-status-pill ${
                isConnected ? "is-online" : "is-offline"
              }`}
              title={
                connectionError ||
                (health
                  ? `Models loaded: ${health.models_loaded.join(", ")}`
                  : "Checking backend")
              }
            >
              <span
                className={`dash-dot ${isConnected ? "online" : "offline"}`}
              />
              <span>
                {isConnected
                  ? `API Ready • ${health.best_model_name.replace(" Classifier", "")}`
                  : "Backend Disconnected"}
              </span>
            </div>

            <div className="dash-profile-chip">
              <div className="dash-avatar">AI</div>
              <span>ML Audit</span>
            </div>
          </div>
        </header>

        <main className="dash-content">
          {connectionError && (
            <div className="dash-note-box is-warn">
              <strong>Backend Notice:</strong> {connectionError} Live metrics
              remain marked unavailable until the FastAPI backend is connected.
            </div>
          )}

          {activeSection === "overview" && (
            <OverviewPage
              overview={overview}
              distribution={distribution}
              missingValues={missingValues}
              metrics={metrics}
              importance={importance}
              fairness={fairness}
              isConnected={isConnected}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "dataset" && (
            <DatasetAnalysisPage
              overview={overview}
              distribution={distribution}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "cleaning" && (
            <DataCleaningPage
              cleaning={cleaning}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "preprocessing" && (
            <DataPreprocessingPage
              overview={overview}
              modelStatus={modelStatus}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "training" && (
            <ModelTrainingPage
              modelStatus={modelStatus}
              isConnected={isConnected}
              onTrained={loadBackendData}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "evaluation" && (
            <ModelEvaluationPage
              metrics={metrics}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "prediction" && (
            <IncomePredictionPage
              schema={overview?.feature_schema || null}
              isConnected={isConnected}
              history={history}
              onNewPrediction={(item) =>
                setHistory((prev) => [item, ...prev])
              }
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "explainability" && (
            <ExplainableAIPage
              importance={importance}
              lastPrediction={history[0] || null}
              isConnected={isConnected}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "fairness" && (
            <FairnessAnalysisPage
              fairness={fairness}
              onRetry={() => void loadBackendData()}
            />
          )}

          {activeSection === "assistant" && (
            <AssistantPage
              lastPredictionInput={history[0]?.input || null}
              isConnected={isConnected}
              onNavigatePredict={() => selectSection("prediction")}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
