// Coordinates use the original frame pixels, with y increasing downward.
export function analyzeSquat(hip, knee, ankle) {
  const thigh = [hip.x - knee.x, hip.y - knee.y];
  const shin = [ankle.x - knee.x, ankle.y - knee.y];
  const lengths = Math.hypot(...thigh) * Math.hypot(...shin);
  if (!Number.isFinite(lengths) || lengths === 0) {
    throw new Error('Mark the hip, knee and ankle at distinct joint positions.');
  }
  const cosine = (thigh[0] * shin[0] + thigh[1] * shin[1]) / lengths;
  const angle = Math.round(Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI);
  const position = hip.y === knee.y ? 'level with' : hip.y > knee.y ? 'below' : 'above';
  return { angle, position };
}
