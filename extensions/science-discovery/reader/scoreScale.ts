// Use only the steps already revealed by replay. Keep the 0–1 scale available.
export function scoreScale(scores: number[]) {
  if (scores.length < 2) return undefined;
  const low = Math.min(...scores);
  const high = Math.max(...scores);
  const spread = high - low;
  if (low < 0 || high > 1 || spread >= 0.6 || spread < 1e-12) return undefined;
  const pad = spread * 0.18;
  return {min: Math.max(0, low - pad), max: Math.min(1, high + pad)};
}

export function tick(value: number, span: number) {
  const decimals = Math.min(6, Math.max(2, 1 - Math.floor(Math.log10(span))));
  if (value > 0.999999 && value < 1) return '1−' + (1 - value).toExponential(1);
  if (value > 0 && value < 0.000001) return value.toExponential(1);
  return String(+value.toFixed(decimals));
}
