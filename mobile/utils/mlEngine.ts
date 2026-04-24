export type MLEngineReading = {
  x: number;
  y: number;
  z: number;
  g?: number;
  t?: number;
};

export type MLEngineResult = {
  probability: number;
  isCrash: boolean;
};

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function mean(values: number[]) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function stdDev(values: number[]) {
  if (!values.length) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - avg) * (value - avg), 0) / values.length;
  return Math.sqrt(variance);
}

// ML-ready interface: swap internals with TFLite/ONNX/API later without touching call sites.
export function predictCrashML(readings: MLEngineReading[]): MLEngineResult {
  if (!readings.length) {
    return { probability: 0, isCrash: false };
  }

  const last10 = readings.slice(-10);
  const gValues = last10.map((reading) => {
    if (typeof reading.g === "number") return reading.g;
    return Math.sqrt(reading.x * reading.x + reading.y * reading.y + reading.z * reading.z);
  });

  const spikeIndices: number[] = [];
  let peak = 0;

  gValues.forEach((g, index) => {
    peak = Math.max(peak, g);
    if (g >= 2.5) spikeIndices.push(index);
  });

  if (!spikeIndices.length) {
    return { probability: 0.08, isCrash: false };
  }

  const spikeCount = spikeIndices.length;
  const firstSpike = spikeIndices[0];
  const lastSpike = spikeIndices[spikeIndices.length - 1];

  const afterSpike = gValues.slice(lastSpike + 1);
  const stillnessWindow = afterSpike.slice(0, Math.min(afterSpike.length, 4));
  const stillnessScore =
    stillnessWindow.length >= 2 &&
    mean(stillnessWindow) <= 1.15 &&
    stdDev(stillnessWindow) <= 0.12
      ? 1
      : 0;

  const irregularity = clamp01(stdDev(gValues) / 1.2);
  const clusteredSpikes = spikeCount >= 2 && lastSpike - firstSpike <= 7;

  let probability = 0;

  probability += clamp01((peak - 2.5) / 1.4) * 0.35;
  probability += clusteredSpikes ? 0.26 : 0.1;
  probability += stillnessScore * 0.3;
  probability += irregularity * 0.14;

  // Single isolated spike is often a drop/false detection.
  if (spikeCount === 1 && stillnessScore === 0) {
    probability -= 0.25;
  }

  const normalized = Number(clamp01(probability).toFixed(2));

  return {
    probability: normalized,
    isCrash: normalized > 0.8,
  };
}
