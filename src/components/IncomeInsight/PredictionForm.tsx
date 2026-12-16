import { FormEvent, useState } from "react";
import type { FeatureSchema, ModelKey, PredictionInput } from "./types";

const DEFAULT_INPUT: PredictionInput = {
  age: 39,
  workclass: "Private",
  education: "Bachelors",
  marital_status: "Married-civ-spouse",
  occupation: "Exec-managerial",
  relationship: "Husband",
  race: "White",
  sex: "Male",
  capital_gain: 0,
  capital_loss: 0,
  hours_per_week: 40,
  native_country: "United-States",
  model_name: "best",
};

interface PredictionFormProps {
  schema: FeatureSchema | null;
  isSubmitting: boolean;
  onSubmit: (input: PredictionInput) => void;
}

const PredictionForm = ({
  schema,
  isSubmitting,
  onSubmit,
}: PredictionFormProps) => {
  const [form, setForm] = useState<PredictionInput>(DEFAULT_INPUT);
  const [validationError, setValidationError] = useState<string | null>(null);

  const updateField = <K extends keyof PredictionInput>(
    key: K,
    value: PredictionInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setValidationError(null);
  };

  const applyPreset = (preset: "high" | "borderline" | "lower") => {
    setValidationError(null);
    if (preset === "high") {
      setForm({
        ...DEFAULT_INPUT,
        age: 42,
        education: "Masters",
        occupation: "Exec-managerial",
        capital_gain: 5178,
        hours_per_week: 50,
        model_name: form.model_name,
      });
    } else if (preset === "borderline") {
      setForm({
        ...DEFAULT_INPUT,
        age: 41,
        education: "Some-college",
        occupation: "Sales",
        capital_gain: 0,
        hours_per_week: 42,
        model_name: form.model_name,
      });
    } else {
      setForm({
        ...DEFAULT_INPUT,
        age: 23,
        education: "HS-grad",
        marital_status: "Never-married",
        occupation: "Other-service",
        relationship: "Not-in-family",
        sex: "Female",
        capital_gain: 0,
        hours_per_week: 35,
        model_name: form.model_name,
      });
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(form.age) || form.age < 17 || form.age > 90) {
      setValidationError("Age must be between 17 and 90.");
      return;
    }
    if (
      !Number.isFinite(form.hours_per_week) ||
      form.hours_per_week < 1 ||
      form.hours_per_week > 99
    ) {
      setValidationError("Hours per week must be between 1 and 99.");
      return;
    }
    if (
      !Number.isFinite(form.capital_gain) ||
      form.capital_gain < 0 ||
      form.capital_gain > 99999
    ) {
      setValidationError("Capital gain must be between 0 and 99,999.");
      return;
    }
    if (
      !Number.isFinite(form.capital_loss) ||
      form.capital_loss < 0 ||
      form.capital_loss > 99999
    ) {
      setValidationError("Capital loss must be between 0 and 99,999.");
      return;
    }
    onSubmit(form);
  };

  const categories = schema?.categories || {};

  const renderSelect = (
    key: keyof Omit<
      PredictionInput,
      "age" | "capital_gain" | "capital_loss" | "hours_per_week" | "model_name"
    >,
    label: string
  ) => {
    const options = categories[key] || [String(form[key])];
    return (
      <label className="ii-field">
        <span>{label}</span>
        <select
          value={form[key]}
          onChange={(e) => updateField(key, e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </label>
    );
  };

  return (
    <form className="ii-form" onSubmit={handleSubmit}>
      <div className="ii-preset-row">
        <span>Presets:</span>
        <button type="button" onClick={() => applyPreset("high")}>
          &gt;50K Profile
        </button>
        <button type="button" onClick={() => applyPreset("borderline")}>
          Uncertain Case
        </button>
        <button type="button" onClick={() => applyPreset("lower")}>
          &le;50K Profile
        </button>
      </div>

      <div className="ii-form-grid">
        <label className="ii-field">
          <span>Model</span>
          <select
            value={form.model_name}
            onChange={(e) =>
              updateField("model_name", e.target.value as ModelKey)
            }
          >
            <option value="best">Best Model (Auto)</option>
            <option value="random_forest">Random Forest</option>
            <option value="logistic_regression">Logistic Regression</option>
            <option value="decision_tree">Decision Tree</option>
          </select>
        </label>

        <label className="ii-field">
          <span>Age (17-90)</span>
          <input
            type="number"
            min={17}
            max={90}
            value={form.age}
            onChange={(e) => updateField("age", Number(e.target.value))}
            required
          />
        </label>

        <label className="ii-field">
          <span>Hours / Week (1-99)</span>
          <input
            type="number"
            min={1}
            max={99}
            value={form.hours_per_week}
            onChange={(e) =>
              updateField("hours_per_week", Number(e.target.value))
            }
            required
          />
        </label>

        {renderSelect("workclass", "Workclass")}
        {renderSelect("education", "Education")}
        {renderSelect("marital_status", "Marital Status")}
        {renderSelect("occupation", "Occupation")}
        {renderSelect("relationship", "Relationship")}
        {renderSelect("sex", "Sex")}
        {renderSelect("race", "Race")}
        {renderSelect("native_country", "Native Country")}

        <label className="ii-field">
          <span>Capital Gain</span>
          <input
            type="number"
            min={0}
            max={99999}
            value={form.capital_gain}
            onChange={(e) =>
              updateField("capital_gain", Number(e.target.value))
            }
            required
          />
        </label>

        <label className="ii-field">
          <span>Capital Loss</span>
          <input
            type="number"
            min={0}
            max={99999}
            value={form.capital_loss}
            onChange={(e) =>
              updateField("capital_loss", Number(e.target.value))
            }
            required
          />
        </label>
      </div>

      {validationError && <div className="ii-form-err">{validationError}</div>}

      <button
        type="submit"
        className="ii-submit-btn"
        disabled={isSubmitting || !schema}
      >
        {isSubmitting ? "Running Pipeline & SHAP..." : "Predict & Explain Income"}
      </button>
    </form>
  );
};

export default PredictionForm;
