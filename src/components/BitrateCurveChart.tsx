import React, { useMemo, useState } from 'react';
import { ParsedAnchorRow } from '../utils/crfCalculator';
import { WindowDots } from './MermaidDecor';

interface BitrateCurveChartProps {
  curvePoints: Array<{ crf: number; bitrate: number }>;
  anchors: ParsedAnchorRow[];
  recommendedCrf: number | null;
  targetBitrate: number;
  valid: boolean;
}

const PALETTE = {
  headerBg: 'from-[#CDF4FA]/90 via-[#EFFCFE]/85 to-[#C4EFF8]/90',
  stroke: '#0C94AC',
  targetStroke: '#087A8F',
  grid: '#D7F0F5',
  ink: '#123B52',
  muted: '#356078',
  halo: '#4CD6EA',
};

export const BitrateCurveChart: React.FC<BitrateCurveChartProps> = ({
  curvePoints,
  anchors,
  recommendedCrf,
  targetBitrate,
  valid,
}) => {
  const [hoveredAnchorId, setHoveredAnchorId] = useState<string | null>(null);

  const chartData = useMemo(() => {
    if (!valid || curvePoints.length === 0) return null;

    const allCrfs = curvePoints.map((p) => p.crf);
    const allBitrates = [
      ...curvePoints.map((p) => p.bitrate),
      ...anchors.map((a) => a.bitrate),
      targetBitrate,
    ];

    const minCrf = Math.min(...allCrfs);
    const maxCrf = Math.max(...allCrfs);
    const minBr = Math.max(0, Math.min(...allBitrates) * 0.85);
    const maxBr = Math.max(...allBitrates) * 1.12;

    const width = 460;
    const height = 220;
    const padLeft = 56;
    const padRight = 20;
    const padTop = 18;
    const padBottom = 34;

    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const toX = (crf: number) => {
      if (maxCrf === minCrf) return padLeft + plotW / 2;
      return padLeft + ((crf - minCrf) / (maxCrf - minCrf)) * plotW;
    };

    const toY = (br: number) => {
      if (maxBr === minBr) return padTop + plotH / 2;
      return padTop + plotH - ((br - minBr) / (maxBr - minBr)) * plotH;
    };

    const linePath = curvePoints
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toX(pt.crf).toFixed(1)} ${toY(pt.bitrate).toFixed(1)}`
      )
      .join(' ');

    const areaPath =
      linePath +
      ` L ${toX(curvePoints[curvePoints.length - 1].crf).toFixed(1)} ${(padTop + plotH).toFixed(1)}` +
      ` L ${toX(curvePoints[0].crf).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    const yTicks = [0, 0.33, 0.66, 1].map((t) => {
      const val = minBr + (maxBr - minBr) * t;
      return { value: val, y: toY(val) };
    });

    const crfSpan = Math.max(1, Math.round(maxCrf - minCrf));
    const step = crfSpan > 8 ? 2 : 1;
    const xTicks: Array<{ crf: number; x: number }> = [];
    for (let c = Math.ceil(minCrf); c <= Math.floor(maxCrf); c += step) {
      xTicks.push({ crf: c, x: toX(c) });
    }

    const integerNodes = xTicks.map((t) => {
      const nearest = curvePoints.reduce((best, pt) =>
        Math.abs(pt.crf - t.crf) < Math.abs(best.crf - t.crf) ? pt : best
      );
      return { crf: t.crf, x: t.x, y: toY(nearest.bitrate) };
    });

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      toX,
      toY,
      linePath,
      areaPath,
      yTicks,
      xTicks,
      integerNodes,
    };
  }, [valid, curvePoints, anchors, targetBitrate]);

  if (!chartData || recommendedCrf === null) {
    return (
      <div className="pearl-window rounded-[28px] overflow-hidden">
        <div
          className={`px-4 py-2.5 bg-gradient-to-r ${PALETTE.headerBg} border-b border-white/80 flex items-center justify-between`}
        >
          <WindowDots />
          <span className="text-xs font-bold tracking-tight" style={{ color: PALETTE.ink }}>
            Bitrate Curve
          </span>
          <span className="w-10" aria-hidden="true" />
        </div>
        <div className="h-[200px] p-5 flex flex-col items-center justify-center text-center">
          <p className="text-sm font-semibold" style={{ color: PALETTE.ink }}>
            Bitrate curve waiting for data
          </p>
          <p className="text-xs mt-1" style={{ color: PALETTE.muted }}>
            Enter at least one CRF &amp; bitrate row and a percentage trend to plot the curve.
          </p>
        </div>
      </div>
    );
  }

  const targetX = chartData.toX(recommendedCrf);
  const targetY = chartData.toY(targetBitrate);

  return (
    <div className="pearl-window rounded-[28px] overflow-hidden">
      <div
        className={`px-4 py-2.5 bg-gradient-to-r ${PALETTE.headerBg} border-b border-white/80 flex items-center justify-between gap-2`}
      >
        <WindowDots />
        <span className="text-xs font-bold tracking-tight" style={{ color: PALETTE.ink }}>
          Bitrate Curve
        </span>
        <span
          className="text-[11px] font-mono tabular-nums font-semibold"
          style={{ color: PALETTE.muted }}
        >
          CRF {recommendedCrf.toFixed(2)}
        </span>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between px-1 mb-1">
          <span className="text-xs font-semibold" style={{ color: PALETTE.ink }}>
            Bitrate vs. CRF
          </span>
          <span className="text-xs font-mono tabular-nums" style={{ color: PALETTE.muted }}>
            Target {Math.round(targetBitrate).toLocaleString()} kbps
          </span>
        </div>

        <svg
          viewBox={`0 0 ${chartData.width} ${chartData.height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Exponential curve of predicted bitrate across CRF values"
        >
          <defs>
            <linearGradient id="mermaidPearlCurveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PALETTE.stroke} stopOpacity="0.28" />
              <stop offset="60%" stopColor={PALETTE.halo} stopOpacity="0.1" />
              <stop offset="100%" stopColor={PALETTE.stroke} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          {chartData.yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={chartData.padLeft}
                x2={chartData.width - chartData.padRight}
                y1={tick.y}
                y2={tick.y}
                stroke={PALETTE.grid}
                strokeWidth="1.2"
              />
              <text
                x={chartData.padLeft - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                style={{ fill: PALETTE.muted }}
                className="text-[10px] font-mono tabular-nums"
              >
                {Math.round(tick.value)}
              </text>
            </g>
          ))}

          {/* X axis ticks */}
          {chartData.xTicks.map((tick) => (
            <g key={tick.crf}>
              <line
                x1={tick.x}
                x2={tick.x}
                y1={chartData.padTop + chartData.plotH}
                y2={chartData.padTop + chartData.plotH + 4}
                stroke={PALETTE.halo}
                strokeWidth="1.2"
              />
              <text
                x={tick.x}
                y={chartData.height - 10}
                textAnchor="middle"
                style={{ fill: PALETTE.muted }}
                className="text-[10px] font-mono tabular-nums"
              >
                {tick.crf}
              </text>
            </g>
          ))}

          {/* Area & Curve */}
          <path d={chartData.areaPath} fill="url(#mermaidPearlCurveFill)" />
          <path
            d={chartData.linePath}
            fill="none"
            stroke={PALETTE.stroke}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Subtle pearl beads along integer CRF positions */}
          {chartData.integerNodes.map((n) => (
            <circle
              key={n.crf}
              cx={n.x}
              cy={n.y}
              r="3"
              fill="#FFFFFF"
              stroke={PALETTE.stroke}
              strokeWidth="1.6"
            />
          ))}

          {/* Target crosshairs */}
          <line
            x1={chartData.padLeft}
            x2={targetX}
            y1={targetY}
            y2={targetY}
            stroke={PALETTE.targetStroke}
            strokeWidth="1.3"
            strokeDasharray="4 3"
          />
          <line
            x1={targetX}
            x2={targetX}
            y1={targetY}
            y2={chartData.padTop + chartData.plotH}
            stroke={PALETTE.targetStroke}
            strokeWidth="1.3"
            strokeDasharray="4 3"
          />

          {/* Measured anchors */}
          {anchors.map((a) => {
            const ax = chartData.toX(a.crf);
            const ay = chartData.toY(a.bitrate);
            const isHovered = hoveredAnchorId === a.id;
            return (
              <g
                key={a.id}
                onMouseEnter={() => setHoveredAnchorId(a.id)}
                onMouseLeave={() => setHoveredAnchorId(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={ax}
                  cy={ay}
                  r={isHovered ? 6.5 : 5}
                  fill={PALETTE.ink}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                {isHovered && (
                  <g
                    transform={`translate(${Math.min(
                      chartData.width - 118,
                      Math.max(chartData.padLeft, ax - 52)
                    )}, ${Math.max(4, ay - 28)})`}
                  >
                    <rect width="108" height="20" rx="7" fill={PALETTE.ink} />
                    <text
                      x="54"
                      y="13.5"
                      textAnchor="middle"
                      className="fill-white text-[9.5px] font-mono tabular-nums"
                    >
                      CRF {a.crf} · {Math.round(a.bitrate)}k
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Target pearl dot */}
          <circle cx={targetX} cy={targetY} r="8.5" fill={PALETTE.halo} fillOpacity="0.28" />
          <circle
            cx={targetX}
            cy={targetY}
            r="5"
            fill="#FFFFFF"
            stroke={PALETTE.targetStroke}
            strokeWidth="2.5"
          />
        </svg>

        <div
          className="flex items-center justify-between px-1 pt-1 text-[11px]"
          style={{ color: PALETTE.muted }}
        >
          <span>Measured anchors (solid)</span>
          <span>Target (aqua pearl)</span>
        </div>
      </div>
    </div>
  );
};
