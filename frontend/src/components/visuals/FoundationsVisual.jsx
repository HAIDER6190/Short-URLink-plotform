import React from "react";

export function FoundationsHeroVisual({ className = "" }) {
  return (
    <div className={`relative w-full max-w-[540px] aspect-[4/3] mx-auto select-none ${className}`}>
      {/* Ambient background soft light */}
      <div className="absolute inset-0 bg-gradient-to-tr from-[#7091E6]/20 via-[#ADBBDA]/30 to-transparent dark:from-[#7091E6]/15 dark:via-[#3D52A0]/20 rounded-3xl blur-2xl transform -rotate-3 scale-95" />

      {/* SVG 3D Dimensional Geometry */}
      <svg
        viewBox="0 0 600 450"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 w-full h-full drop-shadow-xl"
      >
        <defs>
          {/* Gradients matching #3D52A0, #7091E6, #8697C4, #ADBBDA, #EDE8F5 */}
          <linearGradient id="prismTop" x1="180" y1="80" x2="380" y2="140" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#EDE8F5" />
          </linearGradient>

          <linearGradient id="prismLeft" x1="180" y1="120" x2="260" y2="340" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7091E6" />
            <stop offset="100%" stopColor="#3D52A0" />
          </linearGradient>

          <linearGradient id="prismRight" x1="260" y1="140" x2="420" y2="360" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8697C4" />
            <stop offset="60%" stopColor="#7091E6" />
            <stop offset="100%" stopColor="#3D52A0" />
          </linearGradient>

          <linearGradient id="floatingArch" x1="280" y1="60" x2="480" y2="280" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
            <stop offset="40%" stopColor="#ADBBDA" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#7091E6" stopOpacity="0.9" />
          </linearGradient>

          <linearGradient id="sphereGrad" x1="140" y1="140" x2="220" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor="#ADBBDA" />
            <stop offset="100%" stopColor="#3D52A0" />
          </linearGradient>

          <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Shadow base plane */}
        <ellipse cx="300" cy="380" rx="200" ry="24" fill="#3D52A0" fillOpacity="0.12" filter="url(#softGlow)" />

        {/* Background Architectural Monolith (Slanted 3D Block) */}
        <g transform="translate(40, -10)">
          {/* Top face */}
          <polygon points="340,110 440,70 410,50 310,90" fill="#FFFFFF" fillOpacity="0.6" stroke="#ADBBDA" strokeWidth="1" />
          {/* Right face */}
          <polygon points="440,70 410,50 410,250 440,270" fill="#ADBBDA" fillOpacity="0.4" stroke="#ADBBDA" strokeWidth="1" />
          {/* Front face */}
          <polygon points="310,90 340,110 340,310 310,290" fill="#8697C4" fillOpacity="0.3" stroke="#ADBBDA" strokeWidth="1" />
        </g>

        {/* Central Geometric Monolith (Primary Sculpture) */}
        <g>
          {/* Top Plane (Specular illuminated) */}
          <polygon points="260,110 370,165 270,215 160,160" fill="url(#prismTop)" stroke="#ADBBDA" strokeWidth="1.5" />

          {/* Left Vertical Facet */}
          <polygon points="160,160 270,215 270,360 160,305" fill="url(#prismLeft)" />

          {/* Right Vertical Facet */}
          <polygon points="270,215 370,165 370,310 270,360" fill="url(#prismRight)" />

          {/* Precision Light Edges */}
          <line x1="270" y1="215" x2="270" y2="360" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.5" />
          <line x1="160" y1="160" x2="270" y2="215" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.5" />
          <line x1="270" y1="215" x2="370" y2="165" stroke="#EDE8F5" strokeOpacity="0.5" strokeWidth="1" />
        </g>

        {/* Floating Architectural Curved Arch / Ring */}
        <path
          d="M 280,180 C 350,110 470,160 470,250 C 470,320 380,350 310,310"
          fill="none"
          stroke="url(#floatingArch)"
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray="400"
          strokeDashoffset="0"
          className="transition-all duration-700"
        />

        {/* Subtle Floating Sphere (Data Point) */}
        <circle cx="160" cy="120" r="28" fill="url(#sphereGrad)" filter="url(#softGlow)" />
        <circle cx="150" cy="110" r="6" fill="#FFFFFF" fillOpacity="0.8" />

        {/* Foreground Minimal Metric Card */}
        <g transform="translate(320, 240)">
          <rect
            x="0"
            y="0"
            width="170"
            height="85"
            rx="14"
            className="fill-white dark:fill-[#1A1D2E] stroke-[#ADBBDA] dark:stroke-[#2A2D3E]"
            strokeWidth="1.2"
            filter="url(#softGlow)"
          />
          {/* Card Content */}
          <circle cx="28" cy="28" r="10" fill="#7091E6" fillOpacity="0.2" />
          <path d="M 24,28 L 27,31 L 33,25" fill="none" stroke="#3D52A0" className="dark:stroke-[#7091E6]" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="46" y="32" fill="#8697C4" className="dark:fill-[#94A3B8]" fontSize="11" fontWeight="600" letterSpacing="0.05em">ANALYTICS</text>
          <text x="24" y="62" fill="#1A1D2E" className="dark:fill-white" fontSize="20" fontWeight="700">99.98%</text>
          <text x="100" y="62" fill="#3D52A0" className="dark:fill-[#7091E6]" fontSize="11" fontWeight="600">Active</text>
        </g>
      </svg>
    </div>
  );
}
