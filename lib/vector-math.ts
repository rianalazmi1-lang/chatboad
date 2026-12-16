export function dotProduct(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

export function magnitude(v: number[]): number {
  let sumSq = 0;
  for (let i = 0; i < v.length; i++) {
    sumSq += v[i] * v[i];
  }
  return Math.sqrt(sumSq);
}

export function normalizeVector(v: number[]): number[] {
  const mag = magnitude(v);
  if (mag === 0) return v.slice();
  return v.map((val) => val / mag);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }
  const magA = magnitude(a);
  const magB = magnitude(b);
  if (magA === 0 || magB === 0) {
    return 0;
  }
  const sim = dotProduct(a, b) / (magA * magB);
  if (!Number.isFinite(sim)) return 0;
  return Math.max(-1, Math.min(1, sim));
}
