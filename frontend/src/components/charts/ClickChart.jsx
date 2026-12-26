"use client";

import React, { useState } from "react";
import { formatNumber } from "../../lib/utils";

export function ClickChart({ data = [], period = "30d", className = "" }) {
  const [hoveredPoint, setHoveredPoint] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-xs text-[#8697C4] dark:text-gray-400">
        No click activity recorded in this period.
      </div>
    );
  }

  const width = 800;
  const height = 240;
  const padding = { top: 20, right: 30, bottom: 40, left: 40 };

  const graphWidth = width - padding.left - padding.right;
  const graphHeight = height - padding.top - padding.bottom;

  const maxClicks = Math.max(...data.map((d) => d.clicks || 0), 5);

  const points = data.map((d, i) => {
    const x = padding.left + (i / Math.max(data.length - 1, 1)) * graphWidth;
    const y = padding.top + graphHeight - ((d.clicks || 0) / maxClicks) * graphHeight;
    return { x, y, ...d };
  });

  // Build SVG path
  const pathD = points.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x},${pt.y}` : `${acc} L ${pt.x},${pt.y}`;
  }, "");

  const areaD = `${pathD} L ${points[points.length - 1].x},${padding.top + graphHeight} L ${points[0].x},${
    padding.top + graphHeight
  } Z`;

  // Grid tick lines (4 ticks)
  const yTicks = [0, Math.round(maxClicks * 0.33), Math.round(maxClicks * 0.66), maxClicks];

  return (
    <div className={`relative w-full ${className}`}>
      {/* Tooltip */}
      {hoveredPoint && (
        <div
          className="absolute z-20 pointer-events-none transform -translate-x-1/2 -translate-y-full bg-[#1A1D2E] dark:bg-[#0f1117] text-white text-[11px] rounded-lg px-2.5 py-1.5 shadow-lg border border-[#3D52A0]/40 flex flex-col items-center"
          style={{
            left: `${(hoveredPoint.x / width) * 100}%`,
            top: `${(hoveredPoint.y / height) * 100 - 8}%`,
          }}
        >
          <span className="font-bold text-[#ADBBDA]">{hoveredPoint.date}</span>
          <span className="font-semibold">{formatNumber(hoveredPoint.clicks)} clicks</span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
      >
        <defs>
          <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7091E6" stopOpacity="0.35" />
            <stop offset="85%" stopColor="#7091E6" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#EDE8F5" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines */}
        {yTicks.map((tick, i) => {
          const y = padding.top + graphHeight - (tick / maxClicks) * graphHeight;
          return (
            <g key={i}>
              <line
                x1={padding.left}
                y1={y}
                x2={width - padding.right}
                y2={y}
                stroke="#ADBBDA"
                strokeOpacity="0.4"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={padding.left - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fill="#8697C4"
                fontWeight="500"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Shaded Area */}
        <path d={areaD} fill="url(#areaGradient)" />

        {/* Smooth Trend Line */}
        <path
          d={pathD}
          fill="none"
          stroke="#3D52A0"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Interactive Dots */}
        {points.map((pt, i) => (
          <g key={i} className="cursor-pointer" onMouseEnter={() => setHoveredPoint(pt)} onMouseLeave={() => setHoveredPoint(null)}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredPoint?.date === pt.date ? 6 : 3.5}
              fill="#FFFFFF"
              stroke="#3D52A0"
              strokeWidth={hoveredPoint?.date === pt.date ? 3 : 2}
              className="transition-all duration-150"
            />
          </g>
        ))}

        {/* X-axis date labels (First, Middle, Last) */}
        {points.length > 0 && (
          <>
            <text
              x={points[0].x}
              y={height - 12}
              textAnchor="start"
              fontSize="10"
              fill="#8697C4"
              fontWeight="500"
            >
              {points[0].date}
            </text>
            {points.length > 4 && (
              <text
                x={points[Math.floor(points.length / 2)].x}
                y={height - 12}
                textAnchor="middle"
                fontSize="10"
                fill="#8697C4"
                fontWeight="500"
              >
                {points[Math.floor(points.length / 2)].date}
              </text>
            )}
            <text
              x={points[points.length - 1].x}
              y={height - 12}
              textAnchor="end"
              fontSize="10"
              fill="#8697C4"
              fontWeight="500"
            >
              {points[points.length - 1].date}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
