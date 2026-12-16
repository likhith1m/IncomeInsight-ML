import { FiArrowRight } from "react-icons/fi";
import CharacterModel from "../Character";
import "./LandingScreen.css";

interface LandingScreenProps {
  transitionState: "entering" | "idle" | "exiting";
  onGetStarted: () => void;
}

const LandingScreen = ({
  transitionState,
  onGetStarted,
}: LandingScreenProps) => {
  const stateClass =
    transitionState === "exiting"
      ? "is-exiting"
      : transitionState === "entering"
      ? "is-entering"
      : "";

  return (
    <section
      className={`landing-screen ${stateClass}`}
      aria-label="IncomeInsight 3D Robot Welcome"
    >
      <CharacterModel />

      <div className="landing-hero-overlay">
        <span className="landing-eyebrow">Explainable AI Platform</span>
        <h1 className="landing-title">INCOMEINSIGHT</h1>
        <p className="landing-subtitle">
          Explainable &amp; Fairness-Aware Income Prediction System
        </p>
        <p className="landing-description">
          An intelligent machine learning platform that combines income
          prediction, explainable AI and fairness analysis to make model
          decisions more transparent.
        </p>
        <button
          type="button"
          className="landing-cta-btn"
          onClick={onGetStarted}
          disabled={transitionState === "exiting"}
        >
          <span>GET STARTED</span>
          <span className="landing-cta-arrow" aria-hidden="true">
            <FiArrowRight size={16} />
          </span>
        </button>
      </div>
    </section>
  );
};

export default LandingScreen;
