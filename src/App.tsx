import { useEffect, useRef, useState } from "react";
import DashboardLayout from "./components/Dashboard/DashboardLayout";
import LandingScreen from "./components/Landing/LandingScreen";
import NeonCursor from "./components/NeonCursor";

type ScreenMode = "landing" | "dashboard";

const App = () => {
  const [screen, setScreen] = useState<ScreenMode>("landing");
  const [landingStage, setLandingStage] = useState<
    "entering" | "idle" | "exiting"
  >("idle");
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const handleGetStarted = () => {
    if (landingStage === "exiting") return;
    setLandingStage("exiting");
    transitionTimerRef.current = window.setTimeout(() => {
      setScreen("dashboard");
      setLandingStage("idle");
      transitionTimerRef.current = null;
    }, 420);
  };

  const handleReturnHome = () => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setLandingStage("entering");
    setScreen("landing");
  };

  return (
    <>
      {screen === "landing" ? (
        <LandingScreen
          transitionState={landingStage}
          onGetStarted={handleGetStarted}
        />
      ) : (
        <DashboardLayout onReturnHome={handleReturnHome} />
      )}
      <NeonCursor />
    </>
  );
};

export default App;
