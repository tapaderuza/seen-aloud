/** 95 % interval of Wilson for a share. */
export const wilson = (k, n) => {
  if (!n) return '–';
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), e = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return `${Math.round((100 * (c - e)) / d)}–${Math.round((100 * (c + e)) / d)} %`;
};
