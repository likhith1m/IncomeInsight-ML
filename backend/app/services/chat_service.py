from __future__ import annotations

import re

from app.services.data_service import compute_dataset_analytics
from app.services.explanation_service import (
    explain_single_prediction,
    get_global_importance,
)
from app.services.fairness_service import get_fairness_report
from app.services.prediction_service import load_model_bundle
from app.utils.schemas import ChatRequest, ChatResponse, ExplainRequest

DEFAULT_SUGGESTIONS: list[str] = [
    "Show model comparison",
    "Explain the dataset",
    "Predict income",
    "Compare fairness across groups",
    "What is SHAP?",
    "What are the limitations?",
]


def _contains_any(text: str, keywords: tuple[str, ...]) -> bool:
    for kw in keywords:
        if " " in kw:
            if kw in text:
                return True
        elif re.search(rf"\b{re.escape(kw)}\b", text):
            return True
    return False


def handle_chat_message(req: ChatRequest) -> ChatResponse:
    """Route conversational questions to real backend analytics, ML metrics, SHAP, and fairness data."""
    text = req.message.strip()
    lower = text.lower()

    dataset = compute_dataset_analytics()
    overview = dataset["overview"]
    distribution = dataset["distribution"]
    missing = dataset["missing_values"]
    bundle = load_model_bundle()
    summary = bundle["summary"]
    best_key = summary["best_model"]
    best_info = summary["models"][best_key]
    best_m = best_info["metrics"]

    # 1. Explain current prediction (must be checked before generic 'explain' / 'predict')
    if _contains_any(
        lower,
        (
            "explain this prediction",
            "explain my prediction",
            "explain the prediction",
            "why did it predict",
            "why this prediction",
        ),
    ):
        if req.last_prediction_input is not None:
            explain_req = ExplainRequest(
                **req.last_prediction_input.model_dump(),
                top_k=8,
            )
            explanation = explain_single_prediction(explain_req)
            return ChatResponse(
                intent="explain_prediction",
                reply=explanation["natural_language_explanation"],
                visualization_type="local_explanation",
                data=explanation,
                suggestions=[
                    "Compare fairness across groups",
                    "Show model comparison",
                    "Predict another profile",
                ],
            )
        global_imp = get_global_importance()
        top3 = ", ".join(
            f"{r['label']} (mean |SHAP| {r['mean_abs_shap']:.3f})"
            for r in global_imp["primary_importance"][:3]
        )
        return ChatResponse(
            intent="explain_prediction_missing",
            reply=(
                "No prediction has been submitted in this session yet. Use the Predict Income form to run a profile, "
                f"and I will generate a live SHAP breakdown for it. Globally on {best_info['name']}, the top statistical "
                f"drivers are: {top3}."
            ),
            visualization_type="feature_importance",
            data=global_imp,
            suggestions=["Predict income", "What is SHAP?", "Show model comparison"],
        )

    # 2. Confusion matrix
    if _contains_any(lower, ("confusion matrix", "false positive", "false negative", "tp", "fp")):
        cm = best_info["confusion_matrix"]
        return ChatResponse(
            intent="confusion_matrix",
            reply=(
                f"On the held-out test set ({summary['dataset_rows']['test_held_out']:,} records), "
                f"the best model ({best_info['name']}) achieved True Negatives (<=50K correct): {cm['tn']:,}, "
                f"False Positives: {cm['fp']:,}, False Negatives: {cm['fn']:,}, and "
                f"True Positives (>50K correct): {cm['tp']:,}. "
                f"Precision is {best_m['precision']:.1%} and Recall is {best_m['recall']:.1%}."
            ),
            visualization_type="confusion_matrix",
            data={
                "best_model": best_key,
                "models": {
                    k: {
                        "name": v["name"],
                        "confusion_matrix": v["confusion_matrix"],
                        "metrics": v["metrics"],
                        "classification_report": v["classification_report"],
                    }
                    for k, v in summary["models"].items()
                },
            },
            suggestions=["Show model comparison", "Compare fairness across groups", "What is SHAP?"],
        )

    # 3. Fairness analysis
    if _contains_any(
        lower,
        ("fairness", "bias", "demographic parity", "equal opportunity", "groups", "sex", "race"),
    ):
        fairness = get_fairness_report()
        primary = fairness["primary_report"]
        sex_rep = primary["sex"]
        race_rep = primary["race"]
        return ChatResponse(
            intent="fairness_analysis",
            reply=(
                f"Fairness evaluation for {best_info['name']} on {fairness['evaluated_on']} reveals measurable "
                f"disparities: across Sex, Demographic Parity Difference is {sex_rep['demographic_parity_difference']:.3f} "
                f"and Equal Opportunity Difference is {sex_rep['equal_opportunity_difference']:.3f}. "
                f"Across Race (groups with >=25 test records), Demographic Parity Difference is "
                f"{race_rep['demographic_parity_difference']:.3f} and Equal Opportunity Difference is "
                f"{race_rep['equal_opportunity_difference']:.3f}. Removing sensitive columns alone does not "
                "eliminate disparity because correlated proxy features remain, and predictions are never altered "
                "based on sex or race."
            ),
            visualization_type="fairness_report",
            data=fairness,
            suggestions=[
                "What are the limitations?",
                "Show model comparison",
                "Explain confusion matrix",
            ],
        )

    # 4. Explainable AI / SHAP / Feature Importance
    if _contains_any(
        lower,
        ("shap", "explainable", "xai", "feature importance", "which features", "permutation"),
    ):
        global_imp = get_global_importance()
        top_feats = ", ".join(
            f"{r['label']} (|SHAP|={r['mean_abs_shap']:.3f}, perm={r['permutation_importance']:.3f})"
            for r in global_imp["primary_importance"][:4]
        )
        return ChatResponse(
            intent="explainability_info",
            reply=(
                f"IncomeInsight combines Permutation Importance (ROC-AUC drop when shuffling a held-out feature) "
                f"with SHAP (SHapley Additive exPlanations: TreeExplainer for Decision Tree/Random Forest and "
                f"LinearExplainer for Logistic Regression). On {global_imp['best_model_name']}, the strongest global "
                f"statistical predictors are: {top_feats}. These reflect statistical associations, not causal proof."
            ),
            visualization_type="feature_importance",
            data=global_imp,
            suggestions=[
                "Predict income",
                "Compare fairness across groups",
                "Show model comparison",
            ],
        )

    # 5. Calibration & Uncertainty
    if _contains_any(lower, ("uncertain", "calibration", "brier", "ece", "probability", "confidence")):
        cal = best_info["calibration"]
        return ChatResponse(
            intent="calibration_uncertainty",
            reply=(
                f"IncomeInsight checks probability calibration before presenting scores. {best_info['name']} is "
                f"calibrated using {cal['method']} scaling on a separate training fold, achieving a held-out Brier score "
                f"of {cal['calibrated_brier']:.4f} (raw {cal['raw_brier']:.4f}) and Expected Calibration Error (ECE) "
                f"of {cal['calibrated_ece']:.4f} (raw {cal['raw_ece']:.4f}). Predictions with P(>50K) in [35%, 65%] "
                "are automatically flagged as uncertain for human review."
            ),
            visualization_type="model_comparison",
            data=summary,
            suggestions=["Predict income", "Show model comparison", "What are the limitations?"],
        )

    # 6. Model comparison & algorithms
    if _contains_any(
        lower,
        (
            "compare",
            "comparison",
            "best model",
            "which model",
            "algorithm",
            "algorithms",
            "metrics",
            "accuracy",
            "roc",
            "auc",
            "random forest",
            "logistic",
            "decision tree",
        ),
    ):
        lines = [
            f"{v['name']}: Acc {v['metrics']['accuracy']:.1%}, F1 {v['metrics']['f1_score']:.3f}, "
            f"ROC-AUC {v['metrics']['roc_auc']:.4f}, Calibrated Brier {v['calibration']['calibrated_brier']:.4f}"
            for v in summary["models"].values()
        ]
        return ChatResponse(
            intent="model_comparison",
            reply=(
                f"Three scikit-learn pipelines were trained on {summary['dataset_rows']['train_fit']:,} records and "
                f"evaluated on {summary['dataset_rows']['test_held_out']:,} held-out test records. "
                f"Best model by held-out ROC-AUC: {best_info['name']} (ROC-AUC {best_m['roc_auc']:.4f}, "
                f"Accuracy {best_m['accuracy']:.1%}, F1 {best_m['f1_score']:.3f}). Summary — "
                + " | ".join(lines)
            ),
            visualization_type="model_comparison",
            data=summary,
            suggestions=["Explain confusion matrix", "What is SHAP?", "Compare fairness across groups"],
        )

    # 7. Preprocessing / Missing values / Duplicates / Outliers
    if _contains_any(
        lower,
        ("preprocess", "preprocessing", "missing", "duplicate", "duplicates", "outlier", "outliers", "fnlwgt", "leakage", "clean"),
    ):
        miss_str = ", ".join(
            f"{m['column']}: {m['missing_count']:,} ({m['missing_percent']}%)"
            for m in missing["columns"]
        )
        return ChatResponse(
            intent="preprocessing",
            reply=(
                f"From {overview['raw_records']['combined_total']:,} combined records, "
                f"{overview['raw_records']['duplicates_detected']} exact duplicate rows were removed prior to "
                f"splitting ({overview['raw_records']['unique_records']:,} unique). Missing '?' markers ({miss_str}) "
                "were converted to NaN and imputed inside the training-only ColumnTransformer as 'Unknown' for "
                "categoricals, with StandardScaler on numeric features and OneHotEncoder on categoricals. "
                "'fnlwgt' and redundant 'education_num' were excluded."
            ),
            visualization_type="missing_values",
            data={
                "overview": overview,
                "missing_values": missing,
                "outlier_analysis": distribution["outlier_analysis"],
            },
            suggestions=["Explain the dataset", "Show model comparison", "Predict income"],
        )

    # 8. Dataset overview / records / features / distribution
    if _contains_any(
        lower,
        ("dataset", "records", "how many", "features", "columns", "distribution", "census", "adult"),
    ):
        target_str = ", ".join(
            f"{t['label']}: {t['count']:,} ({t['percentage']}%)"
            for t in distribution["target_distribution"]
        )
        return ChatResponse(
            intent="dataset_overview",
            reply=(
                f"The UCI Adult Census Income archive contains {overview['raw_records']['adult_data']:,} rows in "
                f"adult.data and {overview['raw_records']['adult_test']:,} rows in adult.test "
                f"({overview['raw_records']['combined_total']:,} total; {overview['raw_records']['unique_records']:,} "
                f"unique after removing {overview['raw_records']['duplicates_detected']} duplicates). "
                f"It uses {overview['shape']['modelling_features']} modelling features (4 numerical, 8 categorical) "
                f"to classify income: {target_str}."
            ),
            visualization_type="dataset_overview",
            data={"overview": overview, "distribution": distribution, "missing_values": missing},
            suggestions=[
                "What preprocessing was performed?",
                "Show model comparison",
                "Predict income",
            ],
        )

    # 11. About / Project introduction / Problem statement (checked before generic 'income' predict trigger)
    if _contains_any(
        lower,
        ("what is incomeinsight", "incomeinsight", "what is this", "problem", "about", "hello", "hi", "help", "what can you do"),
    ) and not _contains_any(lower, ("predict", "estimate", "calculator", "test profile")):
        return ChatResponse(
            intent="about_incomeinsight",
            reply=(
                "IncomeInsight is an Explainable and Fairness-Aware Income Prediction System built on the UCI Adult "
                "Census Income dataset (48,842 raw records). It predicts whether annual income exceeds $50K using three "
                f"calibrated scikit-learn models (best: {best_info['name']}, ROC-AUC {best_m['roc_auc']:.4f}), provides "
                "SHAP & permutation explanations, flags uncertain predictions for human review, and audits group fairness "
                "across sex and race."
            ),
            visualization_type=None,
            data=None,
            suggestions=DEFAULT_SUGGESTIONS,
        )

    # 9. Predict income prompt trigger
    if _contains_any(lower, ("predict", "estimate", "predict income", "salary", "test profile", "calculator")):
        return ChatResponse(
            intent="predict_prompt",
            reply=(
                "Open or fill the Predict Income form below with all 12 census attributes (age, workclass, education, "
                "marital status, occupation, relationship, race, sex, capital gain/loss, hours/week, native country). "
                "I will run the saved pipeline, report the calibrated probability, flag uncertain cases, and compute a live SHAP explanation."
            ),
            visualization_type="prediction_form",
            data={"feature_schema": overview["feature_schema"], "best_model": best_key},
            suggestions=["Explain the dataset", "Show model comparison", "What is SHAP?"],
        )

    # 10. Limitations
    if _contains_any(lower, ("limitation", "limitations", "caveat", "caveats", "drawback", "weakness", "ethical")):
        return ChatResponse(
            intent="limitations",
            reply=(
                "Key limitations of IncomeInsight: (1) The UCI Adult dataset is from the 1994 US Census and reflects "
                "historical wage distributions and $50K thresholds that do not map directly to modern salaries; "
                "(2) Predictions and SHAP attributions show statistical associations, not causation; "
                "(3) Demographic disparities persist even when sensitive attributes are omitted due to proxy variables "
                "like relationship and occupation; (4) Borderline predictions (35%-65%) require human review."
            ),
            visualization_type=None,
            data={"limitations": get_fairness_report()["limitations"]},
            suggestions=["Compare fairness across groups", "What is SHAP?", "Show model comparison"],
        )

    # 12. Unsupported / Honest fallback
    return ChatResponse(
        intent="unsupported",
        reply=(
            "I can only answer questions grounded in the IncomeInsight ML system, the UCI Adult Census dataset, "
            "model evaluation metrics, SHAP explainability, probability calibration, and group fairness reports. "
            "Try asking about the dataset, preprocessing, model comparison, confusion matrix, SHAP, fairness, "
            "limitations, or open the Predict Income form."
        ),
        visualization_type=None,
        data=None,
        suggestions=DEFAULT_SUGGESTIONS,
    )
