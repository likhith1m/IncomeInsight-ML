import { useState } from "react";

export const EmptyAwaitingState = ({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) => (
  <div className="dash-empty-box">
    <strong>{title}</strong>
    <span>{message}</span>
    {onRetry && (
      <button type="button" className="dash-ghost-btn" onClick={onRetry}>
        Retry Backend Connection
      </button>
    )}
  </div>
);

export interface DoughnutSlice {
  label: string;
  value: number;
  percentage: number;
  color: string;
}

export const DoughnutChart = ({ slices }: { slices: DoughnutSlice[] }) => {
  const [hovered, setHovered] = useState<DoughnutSlice | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0) || 1;
  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  let offsetAcc = 0;
  const segments = slices.map((slice) => {
    const frac = slice.value / total;
    const dash = frac * circumference;
    const seg = { ...slice, dash, offset: -offsetAcc };
    offsetAcc += dash;
    return seg;
  });

  return (
    <div className="dash-chart-box" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 22, flexWrap: "wrap" }}>
        <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="Income distribution doughnut chart">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="22"
          />
          <g transform="rotate(-90 80 80)">
            {segments.map((seg) => (
              <circle
                key={seg.label}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={hovered?.label === seg.label ? 26 : 22}
                strokeDasharray={`${seg.dash} ${circumference}`}
                strokeDashoffset={seg.offset}
                style={{ cursor: "pointer", transition: "stroke-width 0.15s" }}
                onMouseEnter={() => setHovered(seg)}
                onMouseLeave={() => setHovered(null)}
              />
            ))}
          </g>
          <text x="80" y="76" textAnchor="middle" fill="#f3eff6" fontSize="15" fontWeight="700">
            {hovered ? `${hovered.percentage}%` : total.toLocaleString()}
          </text>
          <text x="80" y="94" textAnchor="middle" fill="rgba(234,229,236,0.62)" fontSize="10.5">
            {hovered ? hovered.label : "Unique Rows"}
          </text>
        </svg>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {slices.map((s) => (
            <div
              key={s.label}
              className="dash-legend-item"
              style={{ fontSize: 12.5 }}
              onMouseEnter={() => setHovered(s)}
              onMouseLeave={() => setHovered(null)}
            >
              <span className="dash-swatch" style={{ background: s.color }} />
              <span>
                <strong>{s.label}</strong>: {s.value.toLocaleString()} ({s.percentage}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export interface GroupedSeries {
  name: string;
  color: string;
  values: number[];
}

export const GroupedBarChart = ({
  categories,
  series,
  formatValue = (v) => `${(v * 100).toFixed(1)}%`,
}: {
  categories: string[];
  series: GroupedSeries[];
  formatValue?: (val: number) => string;
}) => {
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    label: string;
  } | null>(null);

  const w = 520;
  const h = 215;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const groupW = innerW / Math.max(1, categories.length);
  const barW = Math.min(24, (groupW * 0.72) / Math.max(1, series.length));

  return (
    <div className="dash-chart-box">
      {tooltip && (
        <div
          className="dash-tooltip"
          style={{ left: `${tooltip.x}%`, top: `${tooltip.y}%`, transform: "translate(-50%, -110%)" }}
        >
          {tooltip.label}
        </div>
      )}
      <svg viewBox={`0 0 ${w} ${h}`} className="dash-svg" role="img">
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = padT + (1 - tick) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="rgba(194,164,255,0.1)"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="rgba(234,229,236,0.52)"
                fontSize="9.5"
              >
                {Math.round(tick * 100)}%
              </text>
            </g>
          );
        })}

        {categories.map((cat, cIdx) => {
          const groupStart = padL + cIdx * groupW;
          const totalBarsW = series.length * (barW + 4) - 4;
          const startX = groupStart + (groupW - totalBarsW) / 2;

          return (
            <g key={cat}>
              {series.map((ser, sIdx) => {
                const val = Math.max(0, Math.min(1, ser.values[cIdx] ?? 0));
                const bh = val * innerH;
                const bx = startX + sIdx * (barW + 4);
                const by = padT + innerH - bh;
                return (
                  <rect
                    key={ser.name}
                    x={bx}
                    y={by}
                    width={barW}
                    height={bh}
                    rx={4}
                    fill={ser.color}
                    opacity={0.9}
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() =>
                      setTooltip({
                        x: ((bx + barW / 2) / w) * 100,
                        y: (by / h) * 100,
                        label: `${ser.name} • ${cat}: ${formatValue(val)}`,
                      })
                    }
                    onMouseLeave={() => setTooltip(null)}
                  />
                );
              })}
              <text
                x={groupStart + groupW / 2}
                y={h - 10}
                textAnchor="middle"
                fill="rgba(234,229,236,0.72)"
                fontSize="10.5"
              >
                {cat}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="dash-legend" style={{ marginTop: 6 }}>
        {series.map((s) => (
          <span key={s.name} className="dash-legend-item">
            <span className="dash-swatch" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
};

export const CurvePlotSvg = ({
  curves,
  xLabel,
  yLabel,
  diagonal,
}: {
  curves: {
    name: string;
    color: string;
    points: { x: number; y: number }[];
  }[];
  xLabel: string;
  yLabel: string;
  diagonal?: boolean;
}) => {
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const w = 420;
  const h = 230;
  const padL = 40;
  const padR = 16;
  const padT = 14;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const toPath = (pts: { x: number; y: number }[]) =>
    pts
      .map((p, idx) => {
        const px = padL + p.x * innerW;
        const py = padT + (1 - p.y) * innerH;
        return `${idx === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div className="dash-chart-box">
      <svg viewBox={`0 0 ${w} ${h}`} className="dash-svg" role="img">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line
              x1={padL}
              y1={padT + (1 - t) * innerH}
              x2={w - padR}
              y2={padT + (1 - t) * innerH}
              stroke="rgba(194,164,255,0.1)"
            />
            <text
              x={padL - 6}
              y={padT + (1 - t) * innerH + 3}
              textAnchor="end"
              fill="rgba(234,229,236,0.52)"
              fontSize="9.5"
            >
              {t.toFixed(2)}
            </text>
          </g>
        ))}

        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={h - padB}
          stroke="rgba(194,164,255,0.28)"
        />
        <line
          x1={padL}
          y1={h - padB}
          x2={w - padR}
          y2={h - padB}
          stroke="rgba(194,164,255,0.28)"
        />
        {diagonal && (
          <line
            x1={padL}
            y1={h - padB}
            x2={w - padR}
            y2={padT}
            stroke="rgba(234,229,236,0.2)"
            strokeDasharray="4 4"
          />
        )}

        {curves.map((c) => (
          <g key={c.name}>
            <path
              d={toPath(c.points)}
              fill="none"
              stroke={c.color}
              strokeWidth={2.4}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoverInfo(c.name)}
              onMouseLeave={() => setHoverInfo(null)}
            />
          </g>
        ))}

        <text
          x={padL + innerW / 2}
          y={h - 8}
          textAnchor="middle"
          fill="rgba(234,229,236,0.65)"
          fontSize="10.5"
        >
          {xLabel}
        </text>
        <text
          x={12}
          y={padT + innerH / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${padT + innerH / 2})`}
          fill="rgba(234,229,236,0.65)"
          fontSize="10.5"
        >
          {yLabel}
        </text>
      </svg>

      <div className="dash-legend" style={{ marginTop: 6 }}>
        {curves.map((c) => (
          <span
            key={c.name}
            className="dash-legend-item"
            style={{
              opacity: hoverInfo && hoverInfo !== c.name ? 0.45 : 1,
              transition: "opacity 0.15s",
            }}
          >
            <span className="dash-swatch" style={{ background: c.color }} />
            {c.name}
          </span>
        ))}
      </div>
    </div>
  );
};
