import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def run_verification() -> None:
    with TestClient(app) as client:
        for path in [
            "/api/health",
            "/api/dataset/overview",
            "/api/dataset/distribution",
            "/api/dataset/missing-values",
            "/api/models/metrics",
            "/api/models/comparison",
            "/api/explain/global",
            "/api/fairness/report",
        ]:
            resp = client.get(path)
            assert resp.status_code == 200, f"{path} failed: {resp.status_code} {resp.text}"
            print(f"GET {path:30s} -> 200 OK")

        sample = {
            "age": 39,
            "workclass": "Private",
            "education": "Bachelors",
            "marital_status": "Married-civ-spouse",
            "occupation": "Exec-managerial",
            "relationship": "Husband",
            "race": "White",
            "sex": "Male",
            "capital_gain": 5178,
            "capital_loss": 0,
            "hours_per_week": 50,
            "native_country": "United-States",
            "model_name": "best",
        }

        pred_resp = client.post("/api/predict", json=sample)
        assert pred_resp.status_code == 200, pred_resp.text
        pred_data = pred_resp.json()
        print(
            f"POST /api/predict              -> {pred_data['predicted_income']} "
            f"(p={pred_data['probability_gt_50k']}, uncertain={pred_data['uncertainty']['is_uncertain']})"
        )

        # Borderline uncertain case check
        borderline = dict(sample, age=41, capital_gain=0, education="Some-college", occupation="Sales", hours_per_week=42)
        b_resp = client.post("/api/predict", json=borderline)
        assert b_resp.status_code == 200, b_resp.text
        b_data = b_resp.json()
        print(
            f"POST /api/predict (borderline) -> {b_data['predicted_income']} "
            f"(p={b_data['probability_gt_50k']}, uncertain={b_data['uncertainty']['is_uncertain']})"
        )

        exp_resp = client.post("/api/explain", json=sample)
        assert exp_resp.status_code == 200, exp_resp.text
        exp_data = exp_resp.json()
        print(
            "POST /api/explain              -> top3:",
            [(c["feature"], c["shap_value"]) for c in exp_data["contributions"][:3]],
        )

        # Validation error check
        bad_resp = client.post("/api/predict", json=dict(sample, age=10))
        assert bad_resp.status_code == 422
        print("POST /api/predict (invalid)    -> 422 Validation Error OK")

        chat_cases = [
            ("What is IncomeInsight?", "about_incomeinsight"),
            ("What problem does this project solve?", "about_incomeinsight"),
            ("Explain the dataset.", "dataset_overview"),
            ("How many records are in the dataset?", "dataset_overview"),
            ("What preprocessing was performed?", "preprocessing"),
            ("What machine learning algorithms are used?", "model_comparison"),
            ("Which model performed best?", "model_comparison"),
            ("Show model comparison.", "model_comparison"),
            ("Predict income.", "predict_prompt"),
            ("Explain this prediction.", "explain_prediction"),
            ("What is SHAP?", "explainability_info"),
            ("Compare fairness across groups.", "fairness_analysis"),
            ("Explain the confusion matrix.", "confusion_matrix"),
            ("What are the limitations of this project?", "limitations"),
            ("Can you tell me the weather in Tokyo?", "unsupported"),
        ]
        for msg, expected_intent in chat_cases:
            rc = client.post("/api/chat", json={"message": msg, "last_prediction_input": sample})
            assert rc.status_code == 200, rc.text
            got = rc.json()["intent"]
            assert got == expected_intent, f"Query '{msg}' expected '{expected_intent}', got '{got}'"
            print(f"CHAT {msg:42s} -> {got} (viz={rc.json()['visualization_type']})")


if __name__ == "__main__":
    run_verification()
