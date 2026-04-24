import { useCallback, useEffect, useRef, useState } from "react";
import { predictCrashML as predictCrashWithEngine, type MLEngineReading } from "../utils/mlEngine";

export type AccelReading = MLEngineReading;

type MlRuntime = {
  ready: boolean;
  fallbackMode: boolean;
  reason: string;
};

function clampProbability(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function useCrashML() {
  const initAttemptedRef = useRef(false);
  const [mlRuntime, setMlRuntime] = useState<MlRuntime>({
    ready: false,
    fallbackMode: true,
    reason: "ml-uninitialized",
  });

  useEffect(() => {
    let active = true;

    async function initialize() {
      if (initAttemptedRef.current) return;
      initAttemptedRef.current = true;

      if (!active) return;
      setMlRuntime({
        ready: true,
        fallbackMode: false,
        reason: "",
      });
    }

    initialize();

    return () => {
      active = false;
    };
  }, []);

  const predictCrashML = useCallback(async (data: AccelReading[]): Promise<number> => {
    if (!initAttemptedRef.current || data.length === 0) {
      throw new Error("ML model is not ready");
    }

    const result = predictCrashWithEngine(data);
    return clampProbability(result.probability);
  }, []);

  return {
    predictCrashML,
    mlRuntime,
  };
}
