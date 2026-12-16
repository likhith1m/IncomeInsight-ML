export type ModelKey =
  | "logistic_regression"
  | "decision_tree"
  | "random_forest"
  | "best";

export interface HealthResponse {
  status: string;
  service: string;
  best_model: Exclude<ModelKey, "best">;
  best_model_name: string;
  models_loaded: string[];
}

export interface FeatureSchema {
  numerical_features: string[];
  categorical_features: string[];
  excluded_features: Record<string, string>;
  categories: Record<string, string[]>;
  numeric_bounds: Record<
    string,
    { min: number; max: number; median: number; mean: number }
  >;
}

export interface DatasetOverview {
  dataset_name: string;
  archive_files: string[];
  raw_records: {
    adult_data: number;
    adult_test: number;
    combined_total: number;
    duplicates_detected: number;
    unique_records: number;
  };
  splits: {
    train_fit_rows: number;
    calibration_rows: number;
    test_rows: number;
    strategy: string;
  };
  shape: {
    raw_columns: number;
    modelling_features: number;
    numerical_features: number;
    categorical_features: number;
  };
  excluded_features: Record<string, string>;
  preprocessing_steps: string[];
  feature_schema: FeatureSchema;
}

export interface GroupRateRow {
  group: string;
  total: number;
  gt_50k: number;
  lte_50k: number;
  gt_50k_percent: number;
}

export interface OutlierRow {
  feature: string;
  min: number;
  q1: number;
  median: number;
  mean: number;
  std?: number;
  q3: number;
  max: number;
  iqr_outlier_count: number;
  iqr_outlier_percent: number;
  note: string;
}

export interface CategoricalSummaryRow {
  feature: string;
  unique_count: number;
  top_category: string;
  top_count: number;
  top_percent: number;
  missing_in_raw: number;
}

export interface DatasetDistribution {
  target_distribution: { label: string; count: number; percentage: number }[];
  by_sex: GroupRateRow[];
  by_race: GroupRateRow[];
  by_education: GroupRateRow[];
  by_age_group: GroupRateRow[];
  outlier_analysis: OutlierRow[];
  categorical_summary?: CategoricalSummaryRow[];
}

export interface DatasetCleaningReport {
  status: string;
  before: {
    total_rows: number;
    duplicate_rows: number;
    missing_marker_cells: number;
    rows_with_missing_markers: number;
    raw_columns: number;
  };
  after: {
    total_rows: number;
    duplicate_rows: number;
    unresolved_missing_cells_in_pipeline: number;
    modelling_features: number;
  };
  inconsistencies_detected: {
    issue: string;
    location: string;
    count: number;
    resolution: string;
  }[];
  missing_values: MissingValuesReport;
}

export interface DatasetPreviewResponse {
  total_preview_pool: number;
  rows: Record<string, string | number>[];
}

export interface ModelStatusItem {
  key: string;
  name: string;
  trained: boolean;
  saved_artifact: string;
  artifact_size_kb: number;
  is_best: boolean;
  description: string;
  hyperparameters: Record<string, string | number>;
  calibration_method: string;
  metrics: ModelDetail["metrics"];
}

export interface ModelsStatusResponse {
  status: string;
  generated_at: string;
  best_model: string;
  best_model_name: string;
  encoded_feature_count: number;
  dataset_rows: {
    unique_total: number;
    train_fit: number;
    calibration: number;
    test_held_out: number;
  };
  models: ModelStatusItem[];
}

export interface TrainModelsResponse {
  status: string;
  generated_at: string;
  best_model: string;
  best_model_name: string;
  models: Record<string, ModelDetail["metrics"]>;
}

export interface MissingValuesReport {
  marker: string;
  total_raw_records: number;
  records_with_any_missing: number;
  records_with_any_missing_percent: number;
  columns: {
    column: string;
    missing_count: number;
    missing_percent: number;
    handling: string;
  }[];
}

export interface ConfusionMatrixData {
  matrix: number[][];
  tn: number;
  fp: number;
  fn: number;
  tp: number;
  labels: string[];
}

export interface ModelDetail {
  key: string;
  name: string;
  metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    roc_auc: number;
    pr_auc: number;
  };
  calibration: {
    method: string;
    raw_brier: number;
    calibrated_brier: number;
    raw_ece: number;
    calibrated_ece: number;
    reliability_bins?: {
      bin_center: number;
      mean_predicted_prob: number;
      observed_fraction: number;
      count: number;
    }[];
  };
  confusion_matrix: ConfusionMatrixData;
  classification_report: Record<string, Record<string, number> | number>;
  roc_curve: { x: number; y: number }[];
  pr_curve: { x: number; y: number }[];
}

export interface ModelsMetricsSummary {
  generated_at: string;
  random_state: number;
  dataset_rows: {
    unique_total: number;
    train_fit: number;
    calibration: number;
    test_held_out: number;
  };
  selection_criterion: string;
  best_model: string;
  best_model_name: string;
  models: Record<string, ModelDetail>;
}

export interface GlobalImportanceRow {
  feature: string;
  label: string;
  permutation_importance: number;
  permutation_std: number;
  mean_abs_shap: number;
}

export interface GlobalImportanceReport {
  best_model: string;
  best_model_name: string;
  permutation_sample_size: number;
  shap_sample_size: number;
  scoring: string;
  by_model: Record<string, GlobalImportanceRow[]>;
  primary_importance: GlobalImportanceRow[];
  note: string;
}

export interface PredictionInput {
  age: number;
  workclass: string;
  education: string;
  marital_status: string;
  occupation: string;
  relationship: string;
  race: string;
  sex: string;
  capital_gain: number;
  capital_loss: number;
  hours_per_week: number;
  native_country: string;
  model_name: ModelKey;
}

export interface PredictionResult {
  model_key: string;
  model_name: string;
  predicted_income: ">50K" | "<=50K";
  probability_gt_50k: number;
  probability_lte_50k: number;
  raw_probability_gt_50k: number;
  calibration: {
    method: string;
    brier_score: number;
    raw_brier_score: number;
    ece: number;
    raw_ece: number;
    is_well_calibrated: boolean;
    note: string;
  };
  uncertainty: {
    is_uncertain: boolean;
    requires_human_review: boolean;
    decision_band: [number, number];
    entropy: number;
    reason: string;
  };
  input_summary: Omit<PredictionInput, "model_name">;
  disclaimer: string;
}

export interface LocalContribution {
  feature: string;
  label: string;
  value: string | number;
  shap_value: number;
  abs_shap: number;
  direction: "positive" | "negative" | "neutral";
  is_sensitive: boolean;
}

export interface LocalExplanation {
  model_key: string;
  model_name: string;
  method: string;
  predicted_income: ">50K" | "<=50K";
  probability_gt_50k: number;
  base_value: number;
  contributions: LocalContribution[];
  positive_influences: LocalContribution[];
  negative_influences: LocalContribution[];
  natural_language_explanation: string;
  ethical_note: string;
}

export interface FairnessGroupMetric {
  group: string;
  count: number;
  actual_gt_50k_rate: number;
  selection_rate: number;
  true_positive_rate: number;
  false_positive_rate: number;
  false_negative_rate: number;
  precision: number;
  recall: number;
  accuracy: number;
}

export interface FairnessAttributeReport {
  attribute: string;
  groups: FairnessGroupMetric[];
  demographic_parity_difference: number;
  equal_opportunity_difference: number;
  false_positive_rate_difference: number;
  stable_group_threshold: number;
}

export interface FairnessReport {
  best_model: string;
  evaluated_on: string;
  by_model: Record<
    string,
    { sex: FairnessAttributeReport; race: FairnessAttributeReport }
  >;
  primary_report: {
    sex: FairnessAttributeReport;
    race: FairnessAttributeReport;
  };
  limitations: string[];
  ethical_policy: string;
}

export interface ChatResponse {
  intent: string;
  reply: string;
  visualization_type: string | null;
  data: Record<string, unknown> | null;
  suggestions: string[];
}

export interface SessionHistoryItem {
  id: string;
  timestamp: string;
  input: PredictionInput;
  prediction: PredictionResult;
  explanation: LocalExplanation;
}
