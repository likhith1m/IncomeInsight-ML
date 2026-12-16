# IncomeInsight — Explainable and Fairness-Aware Income Prediction System

**IncomeInsight** is a full-stack machine learning chatbot application built around an interactive 3D robot assistant (`React` + `Three.js` + `HTML5 Canvas`) and a `FastAPI` + `scikit-learn` + `SHAP` backend trained on the UCI Adult Census Income dataset (`backend/data/adult.zip`).

---

## Problem Statement

Income classification models trained on historical census data often act as opaque black boxes, output uncalibrated probabilities, and inherit demographic disparities. IncomeInsight predicts whether an individual's annual income exceeds `$50K` (`>50K` vs `<=50K`) while surfacing:

1. Calibrated probabilities with explicit uncertainty flagging for human review.
2. Local and global feature attributions via **SHAP** and **Permutation Importance**.
3. Transparent group-level **fairness auditing** across `sex` and `race`.
4. Interactive visualizations and dataset diagnostics inside the 3D robot chatbot interface.

---

## Features

- **Interactive 3D Robot Interface**: Preserves the full-screen 3D character, mouse-tracking eyes, head motion, purple/pink neon lighting, and rainbow neon cursor trail, paired with a translucent IncomeInsight assistant dock/drawer.
- **Dataset Understanding & Leakage-Free Preprocessing**: Inspects `adult.zip` (`adult.data`: 32,561 rows; `adult.test`: 16,281 rows; 48,842 combined; 48,790 unique after removing 52 duplicates prior to splitting), handles `?` missing markers (`workclass`, `occupation`, `native_country`), excludes `fnlwgt` and redundant `education_num`, and fits `StandardScaler` + `OneHotEncoder` strictly on training data.
- **Multi-Model Training & Calibration**: Trains `Logistic Regression`, `Decision Tree Classifier`, and `Random Forest Classifier` inside reproducible `scikit-learn` pipelines (`random_state=42`) with `CalibratedClassifierCV(FrozenEstimator(...))` on a dedicated 15% stratified calibration fold.
- **Model Evaluation & Comparison**: Computes held-out test Accuracy, Precision, Recall, F1-score, ROC-AUC, PR-AUC, Confusion Matrix, Brier Score, Expected Calibration Error (ECE), ROC curve, and Precision-Recall curve.
- **Explainable AI (SHAP + Permutation Importance)**: Uses `shap.TreeExplainer` and `shap.LinearExplainer` aggregated to the 12 human-readable input features for individual explanations, plus held-out ROC-AUC permutation importance and mean `|SHAP|` for global importance.
- **Uncertainty & Calibration Check**: Flags borderline predictions where calibrated `P(>50K)` falls in `[0.35, 0.65]` as uncertain for human review.
- **Fairness Evaluation**: Measures group-level selection rates, TPR, FPR, FNR, precision, recall, Demographic Parity Difference, and Equal Opportunity Difference across `sex` and `race` on the 9,758 held-out test records.
- **Session Prediction History & Inline Charts**: Responsive custom SVG/CSS visualizations for dataset distributions, missing values, model comparison curves, confusion matrices, SHAP attribution bars, and fairness tables.

---

## System Architecture

```text
Portfolio-Website/
├── src/                                  # React + TypeScript + Vite frontend
│   ├── App.tsx                           # Renders 3D Robot, NeonCursor, and IncomeInsightChat
│   ├── components/
│   │   ├── Character/                    # 3D Three.js robot + eye/head tracking + lighting
│   │   ├── NeonCursor.tsx                # Multi-strand rainbow neon HTML5 Canvas cursor trail
│   │   └── IncomeInsight/                # Chatbot drawer, PredictionForm, SVG visualizations, API client
├── backend/                              # FastAPI + scikit-learn + SHAP backend
│   ├── app/
│   │   ├── main.py                       # FastAPI app, CORS, lifespan artifact loading
│   │   ├── routes/                       # chat, prediction, dataset, models, explainability, fairness
│   │   ├── services/                     # data_service, preprocessing, training, prediction, explanation, fairness, chat
│   │   └── utils/schemas.py              # Pydantic request/response validation
│   ├── data/adult.zip                    # Unmodified UCI Adult Census Income dataset archive
│   ├── models/                           # Saved .joblib pipelines, calibrators, and JSON evaluation reports
│   ├── notebooks/verify_api.py           # Automated FastAPI TestClient verification suite
│   ├── train.py                          # One-time reproducible model training & evaluation script
│   └── requirements.txt
└── vite.config.ts                        # Proxies /api -> http://127.0.0.1:8000
```

---

## Dataset Description

- **Source**: UCI Adult Census Income (`backend/data/adult.zip` containing `adult.data` and `adult.test`).
- **Records**: 48,842 raw rows (32,561 in `adult.data`, 16,281 in `adult.test`); 52 exact duplicates removed prior to splitting -> **48,790 unique records**.
- **Split**: Stratified 80/20 train/test split (`9,758` held-out test records), with 15% of training data carved into a stratified calibration fold (`33,177` train-fit / `5,855` calibration).
- **Modelling Features (12)**:
  - Numerical (4): `age`, `capital_gain`, `capital_loss`, `hours_per_week`
  - Categorical (8): `workclass`, `education`, `marital_status`, `occupation`, `relationship`, `race`, `sex`, `native_country`
- **Excluded Features**: `fnlwgt` (census survey weight) and `education_num` (redundant 1-to-1 mapping with `education`).

---

## Measured Model Performance (Held-Out Test Set, n = 9,758)

| Model | Accuracy | Precision | Recall | F1-Score | ROC-AUC | Calibrated Brier | Calibrated ECE |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Random Forest Classifier (Best)** | **86.45%** | **81.49%** | **56.16%** | **0.6650** | **0.9171** | **0.09501** | **0.01098** |
| Logistic Regression | 85.46% | 73.31% | 61.73% | 0.6702 | 0.9092 | 0.10034 | 0.01467 |
| Decision Tree Classifier | 86.15% | 82.72% | 53.30% | 0.6483 | 0.9081 | 0.09698 | 0.01190 |

- **Selection Criterion**: Highest held-out test **ROC-AUC** (with F1-score as tiebreaker).
- **Fairness Snapshot (Random Forest on 9,758 test records)**:
  - Across `sex`: Demographic Parity Difference = `0.1669`, Equal Opportunity Difference = `0.1658`.
  - Across `race`: Demographic Parity Difference = `0.1195`, Equal Opportunity Difference = `0.1847`.

---

## API Endpoints

- `GET /api/health` — API health, loaded models, and best model metadata.
- `GET /api/dataset/overview` — Dataset shape, splits, preprocessing steps, excluded columns, and feature schema.
- `GET /api/dataset/distribution` — Target balance, group `>50K` rates (`sex`, `race`, `education`, `age`), and IQR outlier stats.
- `GET /api/dataset/missing-values` — `?` missing-value counts per column and imputation policy.
- `GET /api/models/metrics` — Full metrics, calibration scores, confusion matrices, ROC curves, and PR curves.
- `GET /api/models/comparison` — Ranked model comparison summary.
- `GET /api/explain/global` — Global Permutation Importance and Mean `|SHAP|` rankings.
- `POST /api/predict` — Validated prediction returning class, calibrated probability, calibration metrics, and uncertainty review flag.
- `POST /api/explain` — Local SHAP attributions (`TreeExplainer` / `LinearExplainer`) + natural-language & ethical notes.
- `GET /api/fairness/report` — Group fairness evaluation across `sex` and `race` for all trained models.
- `POST /api/chat` — Conversational assistant endpoint grounded in live backend data.

---

## Local Setup & Running Instructions

### 1. Install Dependencies

**Backend (Python 3.10+):**
```powershell
cd backend
pip install -r requirements.txt
cd ..
```

**Frontend (Node.js 18+):**
```powershell
npm install
```

### 2. Train & Persist ML Models (One-Time)

*(Note: `backend/models/` already includes trained artifacts; run this whenever you want to retrain from `backend/data/adult.zip`.)*
```powershell
python backend/train.py
```

### 3. Start the Backend Server (Terminal 1)

```powershell
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 4. Start the Frontend Dev Server (Terminal 2)

```powershell
npm run dev
```

Open `http://127.0.0.1:5173/` (or `http://localhost:5173/`). Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 5. Testing Commands

```powershell
# Backend API & Chat Intent Verification Suite
python backend/notebooks/verify_api.py

# Frontend TypeScript, Vite Build & ESLint Checks
npm run build
npm run lint
```

---

## Limitations

1. **Historical 1994 US Census Data**: Labels reflect 1994 wage structures and a nominal `$50K` threshold that do not represent modern income levels or global economies.
2. **Correlation vs. Causation**: Predicted probabilities and SHAP attributions measure statistical patterns learned from historical records, not causal effects.
3. **Proxy Features & Fairness**: Removing `sex` and `race` does not eliminate demographic disparities because features such as `relationship` (`Husband`/`Wife`), `marital_status`, `occupation`, and `hours_per_week` remain correlated with demographic groups.
4. **Statistical Estimate Only**: Predictions are probabilistic estimates and borderline cases (`35%–65%`) are flagged as uncertain for human review; the system must never be used as an automated eligibility or worth judgment tool.
