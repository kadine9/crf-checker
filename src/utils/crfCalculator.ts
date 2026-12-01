export interface AnchorRow {
  id: string;
  labelNumber: string;
  crf: string;
  bitrate: string;
}

export interface ParsedAnchorRow {
  id: string;
  labelNumber: string;
  crf: number;
  bitrate: number;
}

export interface TrendStepRule {
  id: string;
  rawText: string;
  displayLabel: string;
  exactBadgeText: string;
  fromCrf: number | null;
  toCrf: number | null;
  rawPercent: number;
  downPercent: number | null;
  upPercent: number | null;
  direction: 'increase' | 'decrease';
  /** Exact multiplier for bitrate when decreasing CRF by 1 (e.g. +14.61% => 1.1461) */
  perMinusOneCrfFactor: number;
  /** Equivalent percentage when decreasing CRF by 1 */
  normalizedPercentPerMinusOneCrf: number;
  isTableRow: boolean;
}

export interface DetectedInlineAnchor {
  crf: number;
  bitrate: number;
  rawText: string;
}

export interface ParsedTrendResult {
  rules: TrendStepRule[];
  defaultFactorPerMinusOneCrf: number | null;
  detectedAnchors: DetectedInlineAnchor[];
  detectedTargetBitrate: number | null;
  unparsedSegments: string[];
}

export type CalculationMode = 'trend' | 'table' | 'blend';
export type TrendApplyMethod = 'exact' | 'average';

export interface LadderPoint {
  crf: number;
  predictedBitrate: number;
  deltaFromTargetKbps: number;
  deltaFromTargetPercent: number;
  stepPercentFromHigherCrf: number | null;
  isMeasuredAnchor: boolean;
  isNearestInteger: boolean;
}

export interface CalculationOutput {
  valid: boolean;
  errorReason: string | null;
  effectiveMode: CalculationMode;
  recommendedCrf: number | null;
  nearestIntegerCrf: number | null;
  nearestIntegerBitrate: number | null;
  nearestHalfCrf: number | null;
  nearestHalfBitrate: number | null;
  effectiveFactorPerMinusOneCrf: number | null;
  effectivePercentPerMinusOneCrf: number | null;
  stepRangeSummary: string | null;
  primaryAnchor: ParsedAnchorRow | null;
  ladder: LadderPoint[];
  curvePoints: Array<{ crf: number; bitrate: number }>;
  predictBitrate: (crf: number) => number | null;
}

const MIN_VALID_FACTOR = 1.001;
const MAX_VALID_FACTOR = 4.0;

function formatExactNumber(n: number): string {
  const fixed = Number(n.toFixed(4));
  return String(fixed);
}

interface TableColumnMap {
  labelIdx: number;
  bitratesIdx: number;
  downIdx: number;
  upIdx: number;
}

function parsePureNumberCell(cell: string): number | null {
  const cleaned = cell.replace(/[%+\s]/g, '').replace(/,/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : null;
}

function detectTableHeader(line: string): TableColumnMap | null {
  if (!line.includes('|')) return null;
  const cells = line.split('|').map((c) => c.trim().toLowerCase());
  const hasHeaderKeyword = cells.some((c) =>
    /\b(comparison|bitrate|bitrates|down|up|change|diff)\b/i.test(c)
  );
  if (!hasHeaderKeyword) return null;

  return {
    labelIdx: cells.findIndex((c) => /\b(comparison|set|step|crf|pair)\b/i.test(c)),
    bitratesIdx: cells.findIndex((c) => /\b(bitrate|bitrates|kbps)\b/i.test(c)),
    downIdx: cells.findIndex((c) => /\bdown\b/i.test(c)),
    upIdx: cells.findIndex((c) => /\bup\b/i.test(c)),
  };
}

function tryParseTableRow(
  line: string,
  colMap: TableColumnMap | null,
  idx: number
): TrendStepRule | null {
  if (!line.includes('|')) return null;
  const cells = line.split('|').map((c) => c.trim());
  if (cells.length < 2) return null;

  const labelCell =
    colMap && colMap.labelIdx >= 0 && colMap.labelIdx < cells.length
      ? cells[colMap.labelIdx]
      : cells[0];

  let fromCrf: number | null = null;
  let toCrf: number | null = null;
  const crfPairMatch = labelCell.match(
    /crf\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:to|->|=>|↔|<->|-)\s*(?:crf\s*)?(\d+(?:\.\d+)?)/i
  );
  if (crfPairMatch) {
    const a = parseFloat(crfPairMatch[1]);
    const b = parseFloat(crfPairMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
      fromCrf = a;
      toCrf = b;
    }
  }

  if (colMap && (colMap.downIdx >= 0 || colMap.upIdx >= 0)) {
    const downVal =
      colMap.downIdx >= 0 && colMap.downIdx < cells.length
        ? parsePureNumberCell(cells[colMap.downIdx])
        : null;
    const upVal =
      colMap.upIdx >= 0 && colMap.upIdx < cells.length
        ? parsePureNumberCell(cells[colMap.upIdx])
        : null;

    if (upVal !== null && Math.abs(upVal) > 0) {
      const absUp = Math.abs(upVal);
      const absDown = downVal !== null ? Math.abs(downVal) : null;
      const factor = 1 + absUp / 100;
      if (factor >= MIN_VALID_FACTOR && factor <= MAX_VALID_FACTOR) {
        return {
          id: `table-rule-${idx}`,
          rawText: line,
          displayLabel: labelCell,
          exactBadgeText:
            absDown !== null
              ? `Down ${formatExactNumber(absDown)}% · Up +${formatExactNumber(absUp)}%`
              : `Up +${formatExactNumber(absUp)}%`,
          fromCrf,
          toCrf,
          rawPercent: absUp,
          downPercent: absDown,
          upPercent: absUp,
          direction: 'increase',
          perMinusOneCrfFactor: factor,
          normalizedPercentPerMinusOneCrf: (factor - 1) * 100,
          isTableRow: true,
        };
      }
    }

    if (downVal !== null && Math.abs(downVal) > 0 && Math.abs(downVal) < 95) {
      const absDown = Math.abs(downVal);
      const factor = 1 / (1 - absDown / 100);
      if (factor >= MIN_VALID_FACTOR && factor <= MAX_VALID_FACTOR) {
        return {
          id: `table-rule-${idx}`,
          rawText: line,
          displayLabel: labelCell,
          exactBadgeText: `Down ${formatExactNumber(absDown)}%`,
          fromCrf,
          toCrf,
          rawPercent: absDown,
          downPercent: absDown,
          upPercent: null,
          direction: 'decrease',
          perMinusOneCrfFactor: factor,
          normalizedPercentPerMinusOneCrf: (factor - 1) * 100,
          isTableRow: true,
        };
      }
    }
  }

  const numericCandidates: number[] = [];
  cells.forEach((cell, cIdx) => {
    if (cIdx === 0) return;
    if (colMap && cIdx === colMap.bitratesIdx) return;
    if (/↔|<->|->/.test(cell)) return;
    const num = parsePureNumberCell(cell);
    if (num !== null && Math.abs(num) > 0 && Math.abs(num) < 300) {
      numericCandidates.push(Math.abs(num));
    }
  });

  if (numericCandidates.length === 0) return null;

  if (numericCandidates.length >= 2) {
    const a = numericCandidates[0];
    const b = numericCandidates[1];
    if (a < 95 && Math.abs(1 / (1 - a / 100) - (1 + b / 100)) < 0.015) {
      const factor = 1 + b / 100;
      return {
        id: `table-rule-${idx}`,
        rawText: line,
        displayLabel: labelCell,
        exactBadgeText: `Down ${formatExactNumber(a)}% · Up +${formatExactNumber(b)}%`,
        fromCrf,
        toCrf,
        rawPercent: b,
        downPercent: a,
        upPercent: b,
        direction: 'increase',
        perMinusOneCrfFactor: factor,
        normalizedPercentPerMinusOneCrf: (factor - 1) * 100,
        isTableRow: true,
      };
    }
    if (b < 95 && Math.abs(1 / (1 - b / 100) - (1 + a / 100)) < 0.015) {
      const factor = 1 + a / 100;
      return {
        id: `table-rule-${idx}`,
        rawText: line,
        displayLabel: labelCell,
        exactBadgeText: `Down ${formatExactNumber(b)}% · Up +${formatExactNumber(a)}%`,
        fromCrf,
        toCrf,
        rawPercent: a,
        downPercent: b,
        upPercent: a,
        direction: 'increase',
        perMinusOneCrfFactor: factor,
        normalizedPercentPerMinusOneCrf: (factor - 1) * 100,
        isTableRow: true,
      };
    }
  }

  const single = numericCandidates[0];
  const factor = 1 + single / 100;
  if (factor >= MIN_VALID_FACTOR && factor <= MAX_VALID_FACTOR) {
    return {
      id: `table-rule-${idx}`,
      rawText: line,
      displayLabel: labelCell,
      exactBadgeText: `+${formatExactNumber(single)}%`,
      fromCrf,
      toCrf,
      rawPercent: single,
      downPercent: null,
      upPercent: single,
      direction: 'increase',
      perMinusOneCrfFactor: factor,
      normalizedPercentPerMinusOneCrf: (factor - 1) * 100,
      isTableRow: true,
    };
  }

  return null;
}

export function parseTrendText(
  text: string,
  invertStandaloneDecrease = false
): ParsedTrendResult {
  const rules: TrendStepRule[] = [];
  const detectedAnchors: DetectedInlineAnchor[] = [];
  const unparsedSegments: string[] = [];
  let detectedTargetBitrate: number | null = null;

  if (!text.trim()) {
    return {
      rules,
      defaultFactorPerMinusOneCrf: null,
      detectedAnchors,
      detectedTargetBitrate,
      unparsedSegments,
    };
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let activeTableColMap: TableColumnMap | null = null;
  const proseLines: string[] = [];

  lines.forEach((line, lineIdx) => {
    if (/^[-=─━|+:\s]+$/.test(line)) {
      return;
    }

    const headerMap = detectTableHeader(line);
    if (headerMap) {
      activeTableColMap = headerMap;
      return;
    }

    if (line.includes('|')) {
      const tableRule = tryParseTableRow(line, activeTableColMap, lineIdx);
      if (tableRule) {
        rules.push(tableRule);
        return;
      }
    }

    if (
      /^bitrate\s+change/i.test(line) ||
      (/for\s+\S+\.\S+/i.test(line) && !/%/.test(line))
    ) {
      return;
    }

    proseLines.push(line);
  });

  const rawSegments = proseLines
    .flatMap((line) => line.split(/;+|(?<!\d),(?!\d{3}\b)/))
    .map((s) => s.trim())
    .filter(Boolean);

  rawSegments.forEach((segment, idx) => {
    const lower = segment.toLowerCase();

    const targetMatch = lower.match(
      /(?:target|goal|aim(?:ing)?(?:\s+for)?)\s*(?:is|at|=|:)?\s*(\d+(?:[.,]\d+)?)\s*(?:kbps|k|mbps|m)?/i
    );
    if (targetMatch) {
      const val = parseFloat(targetMatch[1].replace(',', ''));
      if (Number.isFinite(val) && val > 0) {
        detectedTargetBitrate = /mbps|m\b/i.test(targetMatch[0]) ? val * 1000 : val;
      }
    }

    const anchorMatchA = lower.match(
      /crf\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:is|at|=|:|->|gives|was)\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(kbps|k|mbps|m)\b/i
    );
    const anchorMatchB = lower.match(
      /(\d+(?:,\d{3})*(?:\.\d+)?)\s*(kbps|k|mbps|m)\s*(?:at|@|for)\s*crf\s*[:=]?\s*(\d+(?:\.\d+)?)/i
    );

    if (anchorMatchA) {
      const crfVal = parseFloat(anchorMatchA[1]);
      let brVal = parseFloat(anchorMatchA[2].replace(/,/g, ''));
      if (/^m/i.test(anchorMatchA[3])) brVal *= 1000;
      if (Number.isFinite(crfVal) && Number.isFinite(brVal) && brVal > 0) {
        detectedAnchors.push({ crf: crfVal, bitrate: brVal, rawText: segment });
      }
    } else if (anchorMatchB) {
      let brVal = parseFloat(anchorMatchB[1].replace(/,/g, ''));
      if (/^m/i.test(anchorMatchB[2])) brVal *= 1000;
      const crfVal = parseFloat(anchorMatchB[3]);
      if (Number.isFinite(crfVal) && Number.isFinite(brVal) && brVal > 0) {
        detectedAnchors.push({ crf: crfVal, bitrate: brVal, rawText: segment });
      }
    }

    const pctMatch = lower.match(/([+-]?\s*\d+(?:\.\d+)?)\s*%/);
    if (!pctMatch) {
      if (!anchorMatchA && !anchorMatchB && !targetMatch) {
        unparsedSegments.push(segment);
      }
      return;
    }

    const signedPctNum = parseFloat(pctMatch[1].replace(/\s+/g, ''));
    if (!Number.isFinite(signedPctNum) || signedPctNum === 0) {
      unparsedSegments.push(segment);
      return;
    }

    // Remove CRF-direction phrases like "per crf decrease" or "via decrease of crf"
    // before checking whether bitrate itself increases or decreases
    const bitrateDirectionText = lower
      .replace(
        /(?:per|on|via|by|when|with|at)\s+(?:a\s+)?(?:crf\s+)?(?:decrease|decreasing|drop|dropping|lower|lowering|increase|increasing|raise|raising)(?:\s+of\s+crf|\s+in\s+crf)?/gi,
        ' '
      )
      .replace(
        /(?:decrease|decreasing|drop|dropping|lower|lowering|increase|increasing|raise|raising)\s+(?:of\s+|in\s+)?crf/gi,
        ' '
      );

    const absPct = Math.abs(signedPctNum);
    const hasExplicitMinus = signedPctNum < 0;
    const hasDecreaseWord =
      /\b(decrease|decreases|decreasing|drop|drops|dropping|down|less|lower|reduce|reduces|reduction|smaller|subtract|subtracts)\b/i.test(
        bitrateDirectionText
      );
    const hasIncreaseWord =
      /\b(increase|increases|increasing|add|adds|adding|added|gain|gains|up|higher|more|bigger|grow|grows|bump|raise|raises)\b/i.test(
        bitrateDirectionText
      );

    let direction: 'increase' | 'decrease' = 'increase';
    if (hasExplicitMinus || (hasDecreaseWord && !hasIncreaseWord)) {
      direction = 'decrease';
    } else if (hasIncreaseWord) {
      direction = 'increase';
    }

    const rangePatterns = [
      /(?:from\s*)?crf\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:to|->|=>|–|—|-)\s*(?:crf\s*)?(\d+(?:\.\d+)?)/i,
      /\b(?:from\s+)?(\d+(?:\.\d+)?)\s*(?:to|->|=>)\s*(?:crf\s*)?(\d+(?:\.\d+)?)\b/i,
      /\bcrf\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\b/i,
    ];

    let fromCrf: number | null = null;
    let toCrf: number | null = null;

    for (const pattern of rangePatterns) {
      const m = lower.match(pattern);
      if (m) {
        const a = parseFloat(m[1]);
        const b = parseFloat(m[2]);
        if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
          fromCrf = a;
          toCrf = b;
          break;
        }
      }
    }

    let perMinusOneCrfFactor: number;

    if (fromCrf !== null && toCrf !== null) {
      const crfDelta = fromCrf - toCrf;
      const ratio = direction === 'increase' ? 1 + absPct / 100 : 1 - absPct / 100;

      if (ratio <= 0.05) {
        unparsedSegments.push(segment);
        return;
      }

      if (crfDelta > 0) {
        perMinusOneCrfFactor = Math.pow(ratio, 1 / crfDelta);
      } else {
        const stepsUp = Math.abs(crfDelta);
        perMinusOneCrfFactor = Math.pow(1 / ratio, 1 / stepsUp);
      }
    } else {
      if (direction === 'increase') {
        perMinusOneCrfFactor = 1 + absPct / 100;
      } else {
        const ratio = 1 - absPct / 100;
        if (ratio <= 0.05) {
          unparsedSegments.push(segment);
          return;
        }
        perMinusOneCrfFactor = invertStandaloneDecrease ? 1 + absPct / 100 : 1 / ratio;
      }
    }

    if (
      !Number.isFinite(perMinusOneCrfFactor) ||
      perMinusOneCrfFactor < MIN_VALID_FACTOR ||
      perMinusOneCrfFactor > MAX_VALID_FACTOR
    ) {
      if (perMinusOneCrfFactor > 0.2 && perMinusOneCrfFactor < 1) {
        perMinusOneCrfFactor = 1 / perMinusOneCrfFactor;
      } else {
        unparsedSegments.push(segment);
        return;
      }
    }

    const displayLabel =
      fromCrf !== null && toCrf !== null ? `CRF ${fromCrf} → ${toCrf}` : 'Per CRF step';
    const exactBadgeText = `${direction === 'increase' ? '+' : '-'}${formatExactNumber(absPct)}% exact`;

    rules.push({
      id: `rule-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      rawText: segment,
      displayLabel,
      exactBadgeText,
      fromCrf,
      toCrf,
      rawPercent: absPct,
      downPercent: direction === 'decrease' ? absPct : null,
      upPercent: direction === 'increase' ? absPct : null,
      direction,
      perMinusOneCrfFactor,
      normalizedPercentPerMinusOneCrf: (perMinusOneCrfFactor - 1) * 100,
      isTableRow: false,
    });
  });

  const defaultFactorPerMinusOneCrf =
    rules.length > 0
      ? Math.exp(
          rules.reduce((sum, r) => sum + Math.log(r.perMinusOneCrfFactor), 0) / rules.length
        )
      : null;

  return {
    rules,
    defaultFactorPerMinusOneCrf,
    detectedAnchors,
    detectedTargetBitrate,
    unparsedSegments,
  };
}

function fitLogLinearRegression(anchors: ParsedAnchorRow[]): {
  alpha: number;
  beta: number;
  factorPerMinusOneCrf: number;
} | null {
  if (anchors.length < 2) return null;

  const uniqueCrfs = new Set(anchors.map((a) => a.crf));
  if (uniqueCrfs.size < 2) return null;

  const n = anchors.length;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;

  for (const a of anchors) {
    const x = a.crf;
    const y = Math.log(a.bitrate);
    sumX += x;
    sumY += y;
    sumXX += x * x;
    sumXY += x * y;
  }

  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-10) return null;

  const beta = (n * sumXY - sumX * sumY) / denom;
  const alpha = (sumY - beta * sumX) / n;

  if (!Number.isFinite(beta) || beta >= -1e-6) return null;

  const factorPerMinusOneCrf = Math.exp(-beta);
  return { alpha, beta, factorPerMinusOneCrf };
}

/**
 * Builds a piecewise exponential curve using exact CRF-pair rules AND sequential Set rules.
 * For Set rules without explicit CRF numbers (e.g. Set 1↔2, Set 2↔3, Set 3↔4):
 * - If setStartCrf is provided (e.g. Set 1 = CRF 21), Set 1↔2 maps to 21↔22, Set 2↔3 to 22↔23, etc.
 * - If setStartCrf is null, sequential rules apply outward in exact order from the anchor CRF
 *   (Step 1 for first -1 CRF step, Step 2 for second, etc.) when applyMethod === 'exact'.
 */
function buildPiecewisePredictor(
  anchor: ParsedAnchorRow,
  rules: TrendStepRule[],
  fallbackFactor: number,
  applyMethod: TrendApplyMethod,
  setStartCrf: number | null
): {
  predictBitrate: (crf: number) => number;
  solveCrf: (targetBitrate: number) => number;
} {
  const unitStepFactors = new Map<number, number[]>();

  if (applyMethod === 'exact') {
    const unmappedSequentialRules: TrendStepRule[] = [];

    for (const rule of rules) {
      if (rule.fromCrf !== null && rule.toCrf !== null) {
        const high = Math.max(rule.fromCrf, rule.toCrf);
        const low = Math.min(rule.fromCrf, rule.toCrf);
        const startInt = Math.round(high);
        const endInt = Math.round(low);
        for (let c = startInt; c > endInt; c--) {
          const list = unitStepFactors.get(c) ?? [];
          list.push(rule.perMinusOneCrfFactor);
          unitStepFactors.set(c, list);
        }
      } else {
        unmappedSequentialRules.push(rule);
      }
    }

    if (unmappedSequentialRules.length > 0) {
      if (setStartCrf !== null && Number.isFinite(setStartCrf)) {
        // Set 1 = setStartCrf, Set 2 = setStartCrf + 1, etc.
        // Step between Set i and Set i+1 corresponds to upper CRF = setStartCrf + i
        unmappedSequentialRules.forEach((rule, idx) => {
          const upperCrf = Math.round(setStartCrf) + idx + 1;
          const list = unitStepFactors.get(upperCrf) ?? [];
          list.push(rule.perMinusOneCrfFactor);
          unitStepFactors.set(upperCrf, list);
        });
      } else {
        // Apply exact sequential rules step-by-step around the anchor CRF
        const baseInt = Math.round(anchor.crf);
        unmappedSequentialRules.forEach((rule, idx) => {
          // Stepping toward lower CRF (higher bitrate): baseInt - idx
          const lowerSideUpperCrf = baseInt - idx;
          if (lowerSideUpperCrf >= 1) {
            const list = unitStepFactors.get(lowerSideUpperCrf) ?? [];
            list.push(rule.perMinusOneCrfFactor);
            unitStepFactors.set(lowerSideUpperCrf, list);
          }
          // Stepping toward higher CRF (lower bitrate): baseInt + 1 + idx
          const higherSideUpperCrf = baseInt + 1 + idx;
          if (higherSideUpperCrf <= 51 && !unitStepFactors.has(higherSideUpperCrf)) {
            unitStepFactors.set(higherSideUpperCrf, [rule.perMinusOneCrfFactor]);
          }
        });
      }
    }
  }

  const getStepFactor = (upperCrfInt: number): number => {
    const list = unitStepFactors.get(upperCrfInt);
    if (!list || list.length === 0) return fallbackFactor;
    return Math.exp(list.reduce((s, f) => s + Math.log(f), 0) / list.length);
  };

  const minCrf = 0;
  const maxCrf = 51;
  const baseCrfInt = Math.min(maxCrf, Math.max(minCrf, Math.round(anchor.crf)));

  const anchorToBaseFactor = getStepFactor(Math.ceil(Math.max(anchor.crf, baseCrfInt)));

  const nodeBitrate = new Map<number, number>();
  nodeBitrate.set(
    baseCrfInt,
    anchor.bitrate * Math.pow(anchorToBaseFactor, anchor.crf - baseCrfInt)
  );

  for (let c = baseCrfInt - 1; c >= minCrf; c--) {
    const prev = nodeBitrate.get(c + 1)!;
    const f = getStepFactor(c + 1);
    nodeBitrate.set(c, prev * f);
  }

  for (let c = baseCrfInt + 1; c <= maxCrf; c++) {
    const prev = nodeBitrate.get(c - 1)!;
    const f = getStepFactor(c);
    nodeBitrate.set(c, prev / f);
  }

  const predictBitrate = (crf: number): number => {
    if (crf <= minCrf) {
      return nodeBitrate.get(minCrf)! * Math.pow(fallbackFactor, minCrf - crf);
    }
    if (crf >= maxCrf) {
      return nodeBitrate.get(maxCrf)! / Math.pow(fallbackFactor, crf - maxCrf);
    }
    const lowInt = Math.floor(crf);
    const highInt = Math.ceil(crf);
    if (lowInt === highInt) {
      return nodeBitrate.get(lowInt)!;
    }
    const f = getStepFactor(highInt);
    return nodeBitrate.get(highInt)! * Math.pow(f, highInt - crf);
  };

  const solveCrf = (targetBitrate: number): number => {
    const bMinCrf = nodeBitrate.get(minCrf)!;
    const bMaxCrf = nodeBitrate.get(maxCrf)!;

    if (targetBitrate >= bMinCrf) {
      return minCrf - Math.log(targetBitrate / bMinCrf) / Math.log(fallbackFactor);
    }
    if (targetBitrate <= bMaxCrf) {
      return maxCrf + Math.log(bMaxCrf / targetBitrate) / Math.log(fallbackFactor);
    }

    for (let c = minCrf; c < maxCrf; c++) {
      const bHigh = nodeBitrate.get(c)!;
      const bLow = nodeBitrate.get(c + 1)!;
      if (targetBitrate <= bHigh && targetBitrate >= bLow) {
        const f = getStepFactor(c + 1);
        return c + 1 - Math.log(targetBitrate / bLow) / Math.log(f);
      }
    }

    return anchor.crf - Math.log(targetBitrate / anchor.bitrate) / Math.log(fallbackFactor);
  };

  return { predictBitrate, solveCrf };
}

export function calculateCrfSolution(params: {
  rows: AnchorRow[];
  trendText: string;
  targetBitrate: number;
  mode: CalculationMode;
  invertStandaloneDecrease?: boolean;
  applyMethod?: TrendApplyMethod;
  setStartCrf?: number | null;
}): CalculationOutput {
  const {
    rows,
    trendText,
    targetBitrate,
    mode,
    invertStandaloneDecrease = false,
    applyMethod = 'exact',
    setStartCrf = null,
  } = params;

  const parsedRows: ParsedAnchorRow[] = rows
    .map((r) => ({
      id: r.id,
      labelNumber: r.labelNumber.trim() || '#',
      crf: parseFloat(r.crf),
      bitrate: parseFloat(r.bitrate),
    }))
    .filter(
      (r) =>
        Number.isFinite(r.crf) &&
        r.crf >= 0 &&
        r.crf <= 63 &&
        Number.isFinite(r.bitrate) &&
        r.bitrate > 0
    );

  const parsedTrend = parseTrendText(trendText, invertStandaloneDecrease);
  const regression = fitLogLinearRegression(parsedRows);

  if (!Number.isFinite(targetBitrate) || targetBitrate <= 0) {
    return {
      valid: false,
      errorReason: 'Enter a target bitrate above 0 kbps.',
      effectiveMode: mode,
      recommendedCrf: null,
      nearestIntegerCrf: null,
      nearestIntegerBitrate: null,
      nearestHalfCrf: null,
      nearestHalfBitrate: null,
      effectiveFactorPerMinusOneCrf: null,
      effectivePercentPerMinusOneCrf: null,
      stepRangeSummary: null,
      primaryAnchor: parsedRows[0] ?? null,
      ladder: [],
      curvePoints: [],
      predictBitrate: () => null,
    };
  }

  if (parsedRows.length === 0) {
    return {
      valid: false,
      errorReason: 'Add at least one measured CRF and bitrate row to anchor the calculation.',
      effectiveMode: mode,
      recommendedCrf: null,
      nearestIntegerCrf: null,
      nearestIntegerBitrate: null,
      nearestHalfCrf: null,
      nearestHalfBitrate: null,
      effectiveFactorPerMinusOneCrf: parsedTrend.defaultFactorPerMinusOneCrf,
      effectivePercentPerMinusOneCrf: parsedTrend.defaultFactorPerMinusOneCrf
        ? (parsedTrend.defaultFactorPerMinusOneCrf - 1) * 100
        : null,
      stepRangeSummary: null,
      primaryAnchor: null,
      ladder: [],
      curvePoints: [],
      predictBitrate: () => null,
    };
  }

  const primaryAnchor = [...parsedRows].sort(
    (a, b) =>
      Math.abs(Math.log(a.bitrate / targetBitrate)) -
      Math.abs(Math.log(b.bitrate / targetBitrate))
  )[0];

  let effectiveMode = mode;
  let predictFn: ((crf: number) => number) | null = null;
  let solveFn: ((target: number) => number) | null = null;
  let effectiveFactor: number | null = null;

  if (mode === 'table') {
    if (regression) {
      effectiveFactor = regression.factorPerMinusOneCrf;
      predictFn = (crf: number) => Math.exp(regression.alpha + regression.beta * crf);
      solveFn = (target: number) => (Math.log(target) - regression.alpha) / regression.beta;
    } else if (parsedTrend.defaultFactorPerMinusOneCrf) {
      effectiveMode = 'trend';
      effectiveFactor = parsedTrend.defaultFactorPerMinusOneCrf;
      const pw = buildPiecewisePredictor(
        primaryAnchor,
        parsedTrend.rules,
        effectiveFactor,
        applyMethod,
        setStartCrf
      );
      predictFn = pw.predictBitrate;
      solveFn = pw.solveCrf;
    } else {
      return {
        valid: false,
        errorReason:
          'Table Fit mode needs at least two CRF rows with different CRF values (or switch to Trend + Anchor).',
        effectiveMode: mode,
        recommendedCrf: null,
        nearestIntegerCrf: null,
        nearestIntegerBitrate: null,
        nearestHalfCrf: null,
        nearestHalfBitrate: null,
        effectiveFactorPerMinusOneCrf: null,
        effectivePercentPerMinusOneCrf: null,
        stepRangeSummary: null,
        primaryAnchor,
        ladder: [],
        curvePoints: [],
        predictBitrate: () => null,
      };
    }
  } else if (mode === 'blend') {
    if (regression && parsedTrend.defaultFactorPerMinusOneCrf) {
      effectiveFactor = Math.sqrt(
        regression.factorPerMinusOneCrf * parsedTrend.defaultFactorPerMinusOneCrf
      );
      const pw = buildPiecewisePredictor(
        primaryAnchor,
        parsedTrend.rules,
        effectiveFactor,
        applyMethod,
        setStartCrf
      );
      predictFn = pw.predictBitrate;
      solveFn = pw.solveCrf;
    } else if (regression) {
      effectiveFactor = regression.factorPerMinusOneCrf;
      predictFn = (crf: number) => Math.exp(regression.alpha + regression.beta * crf);
      solveFn = (target: number) => (Math.log(target) - regression.alpha) / regression.beta;
    } else if (parsedTrend.defaultFactorPerMinusOneCrf) {
      effectiveFactor = parsedTrend.defaultFactorPerMinusOneCrf;
      const pw = buildPiecewisePredictor(
        primaryAnchor,
        parsedTrend.rules,
        effectiveFactor,
        applyMethod,
        setStartCrf
      );
      predictFn = pw.predictBitrate;
      solveFn = pw.solveCrf;
    }
  } else {
    if (parsedTrend.defaultFactorPerMinusOneCrf) {
      effectiveFactor = parsedTrend.defaultFactorPerMinusOneCrf;
      const pw = buildPiecewisePredictor(
        primaryAnchor,
        parsedTrend.rules,
        effectiveFactor,
        applyMethod,
        setStartCrf
      );
      predictFn = pw.predictBitrate;
      solveFn = pw.solveCrf;
    } else if (regression) {
      effectiveMode = 'table';
      effectiveFactor = regression.factorPerMinusOneCrf;
      predictFn = (crf: number) => Math.exp(regression.alpha + regression.beta * crf);
      solveFn = (target: number) => (Math.log(target) - regression.alpha) / regression.beta;
    }
  }

  if (!predictFn || !solveFn || !effectiveFactor) {
    return {
      valid: false,
      errorReason:
        'Enter a percentage trend (e.g. "12% increase at crf 23 to 22" or a Bitrate Change table) or add a second CRF/bitrate row.',
      effectiveMode,
      recommendedCrf: null,
      nearestIntegerCrf: null,
      nearestIntegerBitrate: null,
      nearestHalfCrf: null,
      nearestHalfBitrate: null,
      effectiveFactorPerMinusOneCrf: null,
      effectivePercentPerMinusOneCrf: null,
      stepRangeSummary: null,
      primaryAnchor,
      ladder: [],
      curvePoints: [],
      predictBitrate: () => null,
    };
  }

  const recommendedCrf = solveFn(targetBitrate);
  const nearestIntegerCrf = Math.round(recommendedCrf);
  const nearestHalfCrf = Math.round(recommendedCrf * 2) / 2;

  const nearestIntegerBitrate = predictFn(nearestIntegerCrf);
  const nearestHalfBitrate = predictFn(nearestHalfCrf);

  const centerCrf = Math.max(5, Math.min(46, nearestIntegerCrf));
  const anchorCrfs = new Set(parsedRows.map((r) => Math.round(r.crf * 10) / 10));

  const ladder: LadderPoint[] = [];
  for (let c = centerCrf - 5; c <= centerCrf + 5; c++) {
    if (c < 0 || c > 51) continue;
    const pred = predictFn(c);
    const higherCrfPred = predictFn(c + 1);
    const stepPct =
      higherCrfPred > 0 ? ((pred - higherCrfPred) / higherCrfPred) * 100 : null;
    ladder.push({
      crf: c,
      predictedBitrate: pred,
      deltaFromTargetKbps: pred - targetBitrate,
      deltaFromTargetPercent: ((pred - targetBitrate) / targetBitrate) * 100,
      stepPercentFromHigherCrf: stepPct,
      isMeasuredAnchor: anchorCrfs.has(c),
      isNearestInteger: c === nearestIntegerCrf,
    });
  }

  // Build exact summary label for the readout
  let stepRangeSummary: string | null = null;
  if (effectiveMode !== 'table' && parsedTrend.rules.length > 0) {
    const pcts = parsedTrend.rules.map((r) => r.normalizedPercentPerMinusOneCrf);
    const minP = Math.min(...pcts);
    const maxP = Math.max(...pcts);
    if (parsedTrend.rules.length === 1) {
      stepRangeSummary = parsedTrend.rules[0].exactBadgeText;
    } else if (applyMethod === 'exact' && Math.abs(maxP - minP) > 0.01) {
      stepRangeSummary = `Exact steps (${formatExactNumber(minP)}%–${formatExactNumber(maxP)}%)`;
    } else {
      stepRangeSummary = `Avg +${formatExactNumber((effectiveFactor - 1) * 100)}% / step`;
    }
  } else {
    stepRangeSummary = `+${formatExactNumber((effectiveFactor - 1) * 100)}% / step`;
  }

  const allCrfs = [
    ...parsedRows.map((r) => r.crf),
    recommendedCrf,
    centerCrf - 4,
    centerCrf + 4,
  ];
  const minCurveCrf = Math.max(0, Math.floor(Math.min(...allCrfs)) - 1);
  const maxCurveCrf = Math.min(51, Math.ceil(Math.max(...allCrfs)) + 1);
  const curvePoints: Array<{ crf: number; bitrate: number }> = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const c = minCurveCrf + ((maxCurveCrf - minCurveCrf) * i) / steps;
    curvePoints.push({ crf: c, bitrate: predictFn(c) });
  }

  return {
    valid: true,
    errorReason: null,
    effectiveMode,
    recommendedCrf,
    nearestIntegerCrf,
    nearestIntegerBitrate,
    nearestHalfCrf,
    nearestHalfBitrate,
    effectiveFactorPerMinusOneCrf: effectiveFactor,
    effectivePercentPerMinusOneCrf: (effectiveFactor - 1) * 100,
    stepRangeSummary,
    primaryAnchor,
    ladder,
    curvePoints,
    predictBitrate: predictFn,
  };
}
