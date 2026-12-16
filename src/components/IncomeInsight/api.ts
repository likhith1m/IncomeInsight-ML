import type {
  ChatResponse,
  DatasetCleaningReport,
  DatasetDistribution,
  DatasetOverview,
  DatasetPreviewResponse,
  FairnessReport,
  GlobalImportanceReport,
  HealthResponse,
  LocalExplanation,
  MissingValuesReport,
  ModelKey,
  ModelsMetricsSummary,
  ModelsStatusResponse,
  PredictionInput,
  PredictionResult,
  TrainModelsResponse,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "";

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        if (typeof errBody?.detail === "string") {
          detail = errBody.detail;
        } else if (Array.isArray(errBody?.detail)) {
          detail = errBody.detail
            .map((d: { loc?: string[]; msg?: string }) =>
              `${(d.loc || []).slice(-1)[0] || "field"}: ${d.msg || "invalid"}`
            )
            .join("; ");
        }
      } catch {
        // Keep status message
      }
      throw new Error(detail);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Request timed out while contacting the IncomeInsight API.");
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export const api = {
  health: () => requestJson<HealthResponse>("/api/health"),
  datasetOverview: () => requestJson<DatasetOverview>("/api/dataset/overview"),
  datasetDistribution: () =>
    requestJson<DatasetDistribution>("/api/dataset/distribution"),
  datasetMissingValues: () =>
    requestJson<MissingValuesReport>("/api/dataset/missing-values"),
  datasetCleaning: () =>
    requestJson<DatasetCleaningReport>("/api/dataset/cleaning"),
  datasetPreview: (limit = 12, offset = 0, income = "all") =>
    requestJson<DatasetPreviewResponse>(
      `/api/dataset/preview?limit=${limit}&offset=${offset}&income=${encodeURIComponent(income)}`
    ),
  modelsMetrics: () => requestJson<ModelsMetricsSummary>("/api/models/metrics"),
  modelsStatus: () => requestJson<ModelsStatusResponse>("/api/models/status"),
  trainModels: () =>
    requestJson<TrainModelsResponse>(
      "/api/models/train",
      { method: "POST" },
      120000
    ),
  globalExplain: () => requestJson<GlobalImportanceReport>("/api/explain/global"),
  fairnessReport: () => requestJson<FairnessReport>("/api/fairness/report"),
  predict: (input: PredictionInput) =>
    requestJson<PredictionResult>("/api/predict", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  explain: (input: PredictionInput, topK = 8) =>
    requestJson<LocalExplanation>("/api/explain", {
      method: "POST",
      body: JSON.stringify({ ...input, top_k: topK }),
    }),
  chat: (
    message: string,
    lastPredictionInput: PredictionInput | null,
    modelName: ModelKey = "best"
  ) =>
    requestJson<ChatResponse>("/api/chat", {
      method: "POST",
      body: JSON.stringify({
        message,
        last_prediction_input: lastPredictionInput,
        model_name: modelName,
      }),
    }),
};
