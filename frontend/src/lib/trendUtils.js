/**
 * Compute bounded [-100, +100] relative period-over-period comparison:
 *   ((current - previous) / (current + previous)) * 100
 *
 * Keeps percentage indicators strictly within 0%–100% while safely handling
 * zero previous-period baselines without dividing by zero.
 */
export function computeRelativeComparison(currentTotal = 0, previousTotal = 0) {
  const curr = Math.max(0, Number(currentTotal) || 0);
  const prev = Math.max(0, Number(previousTotal) || 0);

  if (prev <= 0) {
    return {
      currentTotal: curr,
      previousTotal: prev,
      percentageChange: curr === 0 ? 0 : null,
      changeType: curr > 0 ? "new_activity" : "no_change",
      tone: "neutral",
    };
  }

  if (curr === prev) {
    return {
      currentTotal: curr,
      previousTotal: prev,
      percentageChange: 0,
      changeType: "no_change",
      tone: "neutral",
    };
  }

  const raw = ((curr - prev) / (curr + prev)) * 100;
  const percentageChange = Math.round(raw * 10) / 10;

  return {
    currentTotal: curr,
    previousTotal: prev,
    percentageChange,
    changeType: percentageChange > 0 ? "increase" : "decrease",
    tone: percentageChange > 0 ? "increase" : "decrease",
  };
}

/**
 * Build SVG path geometry for a pure single-direction cubic-Bezier curve
 * between previousTotal (left) and currentTotal (right).
 *
 * Guarantees zero up-and-down zigzags:
 * - "increase" -> strictly monotonic upward curve
 * - "decrease" -> strictly monotonic downward curve
 * - flat / zero-previous -> clean flat line or neutral dashed baseline
 */
export function buildDirectionalSparklineGeometry({
  previousTotal = 0,
  currentTotal = 0,
  tone = "neutral",
  width = 120,
  height = 42,
  padX = 4,
  padTop = 6,
  padBottom = 5,
} = {}) {
  const prev = Math.max(0, Number(previousTotal) || 0);
  const curr = Math.max(0, Number(currentTotal) || 0);
  const baselineY = height - padBottom;
  const plotHeight = Math.max(1, baselineY - padTop);
  const x0 = padX;
  const x1 = width - padX;
  const midX = (x0 + x1) / 2;

  if (prev <= 0 || tone === "unavailable") {
    const dashY = baselineY - 2;
    return {
      mode: "dashed",
      x0,
      x1,
      y0: dashY,
      y1: dashY,
      baselineY,
      linePath: "",
      areaPath: "",
      endPoint: null,
    };
  }

  if (tone === "neutral" || curr === prev) {
    const yMid = padTop + plotHeight * 0.5;
    const linePath = `M ${x0.toFixed(2)},${yMid.toFixed(2)} L ${x1.toFixed(2)},${yMid.toFixed(2)}`;
    const areaPath = `${linePath} L ${x1.toFixed(2)},${baselineY.toFixed(2)} L ${x0.toFixed(2)},${baselineY.toFixed(2)} Z`;

    return {
      mode: "flat",
      x0,
      x1,
      y0: yMid,
      y1: yMid,
      baselineY,
      linePath,
      areaPath,
      endPoint: { x: x1, y: yMid },
    };
  }

  const maxVal = Math.max(prev, curr, 1);
  let y0 = baselineY - (prev / maxVal) * plotHeight;
  let y1 = baselineY - (curr / maxVal) * plotHeight;

  // Enforce directional parity with resolved tone under tiny differences
  if (tone === "increase" && y1 >= y0) {
    y1 = Math.max(padTop, y0 - 2);
  } else if (tone === "decrease" && y1 <= y0) {
    y1 = Math.min(baselineY, y0 + 2);
  }

  // Symmetric horizontal-tangent cubic Bezier: B'(t) has constant sign on (0, 1)
  const linePath = `M ${x0.toFixed(2)},${y0.toFixed(2)} C ${midX.toFixed(2)},${y0.toFixed(
    2
  )} ${midX.toFixed(2)},${y1.toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  const areaPath = `${linePath} L ${x1.toFixed(2)},${baselineY.toFixed(
    2
  )} L ${x0.toFixed(2)},${baselineY.toFixed(2)} Z`;

  return {
    mode: "curve",
    x0,
    x1,
    y0,
    y1,
    baselineY,
    linePath,
    areaPath,
    endPoint: { x: x1, y: y1 },
  };
}
