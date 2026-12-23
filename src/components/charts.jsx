import { useId } from 'react';

/**
 * Dependency-free SVG charts. They inherit the theme through CSS variables
 * so dark and light mode stay consistent without a charting library.
 */

export function BarChart({ data = [], height = 190, suffix = '', emptyLabel = 'No data yet' }) {
  const id = useId();
  const max = Math.max(1, ...data.map((d) => Number(d.value) || 0));
  const width = 100;
  const bars = data.length;

  if (!bars) {
    return (
      <div className="empty" style={{ padding: '40px 12px' }}>
        <p className="hint">{emptyLabel}</p>
      </div>
    );
  }

  const slot = width / bars;
  const barWidth = Math.min(11, slot * 0.5);

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height / 3}`} style={{ width: '100%', height, overflow: 'visible' }} role="img">
        <defs>
          <linearGradient id={`${id}-bar`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <line
            key={tick}
            x1="0"
            x2={width}
            y1={height / 3 - (height / 3 - 6) * tick}
            y2={height / 3 - (height / 3 - 6) * tick}
            stroke="var(--border)"
            strokeWidth="0.3"
            strokeDasharray={tick === 0 ? '0' : '1.2 1.2'}
          />
        ))}
        {data.map((item, index) => {
          const value = Number(item.value) || 0;
          const barHeight = Math.max(2, ((height / 3 - 10) * value) / max);
          const x = slot * index + slot / 2 - barWidth / 2;
          return (
            <g key={item.label}>
              <rect
                x={x}
                y={height / 3 - barHeight}
                width={barWidth}
                height={barHeight}
                rx="1.6"
                fill={item.color || `url(#${id}-bar)`}
              />
              <text
                x={slot * index + slot / 2}
                y={height / 3 - barHeight - 2.4}
                textAnchor="middle"
                fontSize="3.4"
                fill="var(--muted)"
                fontWeight="700"
              >
                {value}
                {suffix}
              </text>
              <text
                x={slot * index + slot / 2}
                y={height / 3 + 5}
                textAnchor="middle"
                fontSize="3.2"
                fill="var(--muted)"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Donut({ segments = [], size = 150, thickness = 16, centerLabel, centerValue }) {
  const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} role="img">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-3)"
          strokeWidth={thickness}
        />
        {total > 0 &&
          segments.map((segment) => {
            const value = Number(segment.value) || 0;
            const length = (value / total) * circumference;
            const dash = `${Math.max(0, length - 2)} ${circumference - Math.max(0, length - 2)}`;
            const circle = (
              <circle
                key={segment.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth={thickness}
                strokeLinecap="round"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += length;
            return circle;
          })}
      </svg>
      <div className="value">
        <b>{centerValue ?? total}</b>
        {centerLabel ? <span>{centerLabel}</span> : null}
      </div>
    </div>
  );
}

export function LineChart({ points = [], height = 160, suffix = '' }) {
  const id = useId();
  if (points.length < 2) {
    return (
      <div className="empty" style={{ padding: '36px 12px' }}>
        <p className="hint">Attempt at least two tests to see your trend.</p>
      </div>
    );
  }

  const width = 100;
  const max = Math.max(...points.map((p) => Number(p.value) || 0), 1);
  const min = Math.min(...points.map((p) => Number(p.value) || 0), 0);
  const range = max - min || 1;
  const step = width / (points.length - 1);
  const coords = points.map((point, index) => {
    const x = index * step;
    const y = height / 3 - ((Number(point.value) - min) / range) * (height / 3 - 12) - 4;
    return { x, y, ...point };
  });
  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`).join(' ');
  const area = `${path} L${width},${height / 3} L0,${height / 3} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height / 3}`} style={{ width: '100%', height }} role="img">
      <defs>
        <linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id}-area)`} />
      <path d={path} fill="none" stroke="#6366f1" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round" />
      {coords.map((c) => (
        <g key={c.label}>
          <circle cx={c.x} cy={c.y} r="1.6" fill="#6366f1" stroke="var(--surface)" strokeWidth="0.6" />
          <text x={c.x} y={height / 3 + 5} textAnchor="middle" fontSize="3" fill="var(--muted)">
            {c.label}
          </text>
          <text x={c.x} y={c.y - 4} textAnchor="middle" fontSize="3" fill="var(--muted)" fontWeight="700">
            {Math.round(Number(c.value))}
            {suffix}
          </text>
        </g>
      ))}
    </svg>
  );
}
