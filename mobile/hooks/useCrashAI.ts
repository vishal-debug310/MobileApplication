export type CrashDetectionResult = {
  isCrash: boolean;
  confidence: number;
};

const SPIKE_THRESHOLD = 2.5;
const NEAR_ZERO_THRESHOLD = 1.1;

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function stdDev(values: number[]) {
  if (!values.length) return 0;
  const avg = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - avg) * (value - avg), 0) / values.length;
  return Math.sqrt(variance);
}

// Pattern scoring for crash-like signatures from recent g-force window.
export function detectCrashPattern(readings: number[]): CrashDetectionResult {
  if (!readings.length) {
    return { isCrash: false, confidence: 0 };
  }

  const spikes: number[] = [];
  let peak = 0;

  readings.forEach((g, idx) => {
    peak = Math.max(peak, g);
    if (g >= SPIKE_THRESHOLD) spikes.push(idx);
  });

  if (!spikes.length) {
    return { isCrash: false, confidence: 0 };
  }

  const spikeCount = spikes.length;
  const firstSpike = spikes[0];
  const lastSpike = spikes[spikes.length - 1];
  const spikeDensity = spikeCount / readings.length;

  // Assuming 250ms interval: <=8 samples means about <=2 seconds.
  const clusteredSpikes = spikeCount >= 2 && lastSpike - firstSpike <= 8;

  const postSpikeReadings = readings.slice(lastSpike + 1);
  const inactivityWindow = postSpikeReadings.slice(0, Math.min(postSpikeReadings.length, 4));
  const continuousWindow = postSpikeReadings.slice(0, Math.min(postSpikeReadings.length, 6));

  const inactivityAvg =
    inactivityWindow.length > 0
      ? inactivityWindow.reduce((sum, value) => sum + value, 0) / inactivityWindow.length
      : 0;
  const inactivityScore =
    inactivityWindow.length >= 2 &&
    inactivityAvg <= 1.15 &&
    stdDev(inactivityWindow) <= 0.15 &&
    inactivityWindow.every((value) => value <= NEAR_ZERO_THRESHOLD + 0.1)
      ? 1
      : 0;

  const continuousMovement =
    continuousWindow.length >= 3 &&
    (continuousWindow.reduce((sum, value) => sum + value, 0) / continuousWindow.length > 1.35 ||
      stdDev(continuousWindow) > 0.35);

  let confidence = 0;

  // Strong peak contributes the base score.
  confidence += clamp01((peak - SPIKE_THRESHOLD) / 1.5) * 0.35;

  // Multiple spikes in short interval are often real impact events.
  if (clusteredSpikes) confidence += 0.25;
  confidence += clamp01(spikeDensity * 2) * 0.1;

  // Inactivity after the spike is a strong crash signal.
  confidence += inactivityScore * 0.35;

  // Continuous movement post-spike likely means phone drop/false alarm.
  if (continuousMovement) confidence -= 0.3;

  const normalizedConfidence = clamp01(confidence);
  const isCrash = normalizedConfidence > 0.75;

  return {
    isCrash,
    confidence: Number(normalizedConfidence.toFixed(2)),
  };
}
