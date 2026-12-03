import React, { useMemo, useState } from 'react';
import { ParsedAnchorRow } from '../utils/crfCalculator';

interface BitrateCurveChartProps {
  curvePoints: Array<{ crf: number; bitrate: number }>;
  anchors: ParsedAnchorRow[];
  recommendedCrf: number | null;
  targetBitrate: number;
  valid: boolean;
}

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
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(pt.crf).toFixed(1)} ${toY(pt.bitrate).toFixed(1)}`)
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
    };
  }, [valid, curvePoints, anchors, targetBitrate]);

  if (!chartData || recommendedCrf === null) {
    return (
      <div className="h-[240px] rounded-[26px] border border-[#C9E5EB] bg-white/95 p-5 shadow-[0_10px_28px_rgba(139,77,128,0.07)] flex flex-col items-center justify-center text-center">
        <p className="text-sm font-medium text-[#173B50]">Bitrate curve waiting for data</p>
        <p className="text-xs text-[#557184] mt-1">
          Enter at least one CRF & bitrate row and a percentage trend to plot the curve.
        </p>
      </div>
    );
  }

  const targetX = chartData.toX(recommendedCrf);
  const targetY = chartData.toY(targetBitrate);

  return (
    <div className="rounded-[26px] border border-[#C9E5EB] bg-white/95 p-5 shadow-[0_10px_28px_rgba(139,77,128,0.07)]">
      <div className="flex items-center justify-between px-1 mb-1">
        <span className="text-xs font-semibold text-[#173B50]">Bitrate vs. CRF Curve</span>
        <span className="text-xs text-[#557184] font-mono tabular-nums">
          Target {Math.round(targetBitrate).toLocaleString()} kbps · CRF {recommendedCrf.toFixed(2)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${chartData.width} ${chartData.height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Exponential curve of predicted bitrate across CRF values"
      >
        <defs>
          <linearGradient id="oceanCurveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0E9DB2" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#66C5D1" stopOpacity="0.09" />
            <stop offset="100%" stopColor="#0E9DB2" stopOpacity="0.01" />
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
              stroke="#EFE6F2"
              strokeWidth="1"
            />
            <text
              x={chartData.padLeft - 8}
              y={tick.y + 3.5}
              textAnchor="end"
              className="fill-[#557184] text-[10px] font-mono tabular-nums"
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
              stroke="#B9D8E0"
              strokeWidth="1"
            />
            <text
              x={tick.x}
              y={chartData.height - 10}
              textAnchor="middle"
              className="fill-[#557184] text-[10px] font-mono tabular-nums"
            >
              {tick.crf}
            </text>
          </g>
        ))}

        {/* Area & Curve */}
        <path d={chartData.areaPath} fill="url(#oceanCurveFill)" />
        <path
          d={chartData.linePath}
          fill="none"
          stroke="#0E9DB2"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Target crosshairs */}
        <line
          x1={chartData.padLeft}
          x2={targetX}
          y1={targetY}
          y2={targetY}
          stroke="#0B91AA"
          strokeWidth="1.3"
          strokeDasharray="4 3"
        />
        <line
          x1={targetX}
          x2={targetX}
          y1={targetY}
          y2={chartData.padTop + chartData.plotH}
          stroke="#0B91AA"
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
              <circle cx={ax} cy={ay} r={isHovered ? 6 : 4.5} fill="#173B50" stroke="#FFFFFF" strokeWidth="2" />
              {isHovered && (
                <g transform={`translate(${Math.min(chartData.width - 118, Math.max(chartData.padLeft, ax - 52))}, ${Math.max(4, ay - 28)})`}>
                  <rect width="108" height="20" rx="6" fill="#173B50" />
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
        <circle cx={targetX} cy={targetY} r="7.5" fill="#66C5D1" fillOpacity="0.22" />
        <circle cx={targetX} cy={targetY} r="4.8" fill="#FFFFFF" stroke="#0B91AA" strokeWidth="2.4" />
      </svg>

      <div className="flex items-center justify-between px-1 pt-1 text-[11px] text-[#557184]">
        <span>Measured anchor points (dark)</span>
        <span>Target pearl (rose)</span>
      </div>
    </div>
  );
};
