# IncomeInsight Backend (FastAPI + scikit-learn + SHAP)

Python FastAPI service powering dataset profiling, preprocessing, calibrated ML classification, SHAP explainability, group fairness auditing, and conversational analytics for **IncomeInsight**.

## Structure

- `app/main.py` — FastAPI application, CORS configuration, lifespan model/analytics preloading.
- `app/routes/` — REST endpoints for dataset, models, prediction, explainability, fairness, and chat.
- `app/services/preprocessing.py` — Loads `data/adult.zip`, removes duplicates prior to splitting, excludes `fnlwgt` and `education_num`, and builds the training-only `ColumnTransformer`.
- `app/services/data_service.py` — Computes dataset overview, distributions, missing `?` markers, and IQR outlier statistics.
- `app/services/training_service.py` — Trains `LogisticRegression`, `DecisionTreeClassifier`, and `RandomForestClassifier`, fits `CalibratedClassifierCV(FrozenEstimator(...))` on a stratified calibration fold, evaluates on held-out test data, and computes permutation importance, global SHAP, and fairness metrics.
- `app/services/prediction_service.py` — Validates input schemas, runs calibrated inference, and flags uncertain `[0.35, 0.65]` predictions for human review.
- `app/services/explanation_service.py` — Computes local SHAP attributions (`TreeExplainer` / `LinearExplainer`) aggregated back to the 12 original features.
- `app/services/fairness_service.py` — Computes group-wise metrics across `sex` and `race` (selection rate, TPR, FPR, FNR, precision, recall, demographic parity difference, equal opportunity difference).
- `app/services/chat_service.py` — Routes conversational intents to live backend metrics, predictions, SHAP, and fairness reports.
- `train.py` — Standalone script to train and persist model artifacts into `models/`.
- `notebooks/verify_api.py` — Automated FastAPI `TestClient` suite verifying all endpoints and chat intents.

## Running

```powershell
cd backend
pip install -r requirements.txt
python train.py
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
