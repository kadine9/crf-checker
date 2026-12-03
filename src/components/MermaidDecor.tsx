import React from 'react';

export const WindowDots: React.FC = () => (
  <div className="flex items-center gap-1.5" aria-hidden="true">
    <span className="w-3 h-3 rounded-full bg-[#FF6F7D] border border-[#E65563]/70 shadow-inner" />
    <span className="w-3 h-3 rounded-full bg-[#FFCA58] border border-[#DFAA37]/70 shadow-inner" />
    <span className="w-3 h-3 rounded-full bg-[#52D681] border border-[#3AB666]/70 shadow-inner" />
  </div>
);

export const ThemeHeartIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M12 20.4s-7.4-4.7-9.2-9C1.5 8.1 3.7 4.6 7.3 4.6c2 0 3.6 1 4.7 2.5 1.1-1.5 2.7-2.5 4.7-2.5 3.6 0 5.8 3.5 4.5 6.8-1.8 4.3-9.2 9-9.2 9Z"
      fill="#32C7DE"
      stroke="#067288"
      strokeWidth="1.5"
    />
    <ellipse
      cx="7.8"
      cy="8.4"
      rx="1.6"
      ry="0.9"
      transform="rotate(-25 7.8 8.4)"
      fill="#FFFFFF"
      opacity="0.85"
    />
  </svg>
);

export const PearlShellSvg: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <svg viewBox="0 0 120 105" className={`${className} sticker-frame`} fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="shellRibs" x1="15" y1="10" x2="105" y2="95" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#D6D3FF" />
        <stop offset="35%" stopColor="#FDE2F3" />
        <stop offset="70%" stopColor="#CCF3FA" />
        <stop offset="100%" stopColor="#A6E4F5" />
      </linearGradient>
      <radialGradient id="pearlBall" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="55%" stopColor="#FCE7F5" />
        <stop offset="100%" stopColor="#B8E7F7" />
      </radialGradient>
    </defs>
    {/* White die-cut sticker outline */}
    <path
      d="M60 12c-26 0-48 18-45 43 2 14 14 23 23 27l-5 8h54l-5-8c9-4 21-13 23-27 3-25-19-43-45-43Z"
      fill="#FFFFFF"
      stroke="#FFFFFF"
      strokeWidth="6"
      strokeLinejoin="round"
    />
    {/* Scallop shell ridges */}
    <path
      d="M60 14c-25 0-45 17-42 40 2 13 13 21 22 25h40c9-4 20-12 22-25 3-23-17-40-42-40Z"
      fill="url(#shellRibs)"
      stroke="#5FA6C8"
      strokeWidth="2.2"
    />
    <path
      d="M60 14v56M43 18l11 52M77 18L66 70M27 29l20 42M93 29L73 71"
      stroke="#8AC5DE"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    {/* Bottom scallop petals */}
    <path d="M26 78c4-9 14-9 19 0H26Z" fill="#FAD7EC" stroke="#7BA6C9" strokeWidth="1.5" />
    <path d="M75 78c5-9 15-9 19 0H75Z" fill="#C9F5EE" stroke="#5FA6C8" strokeWidth="1.5" />
    {/* Luminous pearl */}
    <circle cx="60" cy="64" r="14" fill="url(#pearlBall)" stroke="#FFFFFF" strokeWidth="2.5" />
    <circle cx="60" cy="64" r="14" stroke="#99CBE0" strokeWidth="1" />
    <ellipse
      cx="54.5"
      cy="58.5"
      rx="4"
      ry="2.6"
      transform="rotate(-25 54.5 58.5)"
      fill="#FFFFFF"
      opacity="0.95"
    />
  </svg>
);

export const StarfishSvg: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 80 80" className={`${className} sticker-frame`} fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="starGold" x1="15" y1="10" x2="65" y2="70" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFE8B5" />
        <stop offset="55%" stopColor="#FFC778" />
        <stop offset="100%" stopColor="#F59B78" />
      </linearGradient>
    </defs>
    <path
      d="M40 9l8.5 18.8L69 30.2 53.6 44.3l4.2 20.3L40 54.5 22.2 64.6l4.2-20.3L11 30.2l20.5-2.4L40 9Z"
      fill="url(#starGold)"
      stroke="#FFFFFF"
      strokeWidth="4"
      strokeLinejoin="round"
    />
    <path
      d="M40 11l7.9 17.5 19.1 2.2-14.3 13.1 3.9 18.9L40 53.3l-16.6 9.4 3.9-18.9L13 30.7l19.1-2.2L40 11Z"
      fill="url(#starGold)"
      stroke="#D07D4A"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="40" cy="39" r="2.2" fill="#FFF7E2" />
    <circle cx="40" cy="27" r="1.4" fill="#FFF7E2" />
    <circle cx="51" cy="36" r="1.4" fill="#FFF7E2" />
    <circle cx="29" cy="36" r="1.4" fill="#FFF7E2" />
    <circle cx="47" cy="48" r="1.4" fill="#FFF7E2" />
    <circle cx="33" cy="48" r="1.4" fill="#FFF7E2" />
  </svg>
);

export const CoralSeahorseSvg: React.FC<{ className?: string }> = ({
  className = 'w-20 h-24',
}) => (
  <svg viewBox="0 0 110 120" className={`${className} sticker-frame`} fill="none" aria-hidden="true">
    {/* Pastel coral reef */}
    <path
      d="M44 108V74c0-10-12-12-14-24-1-5 5-7 7-2 2 6 7 8 7 15v-18c0-9 10-10 11-1 0 7-4 12-4 19v45"
      fill="#FDB2C8"
      stroke="#FFFFFF"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M44 108V74c0-10-12-12-14-24-1-5 5-7 7-2 2 6 7 8 7 15v-18c0-9 10-10 11-1 0 7-4 12-4 19v45"
      fill="#FDB2C8"
      stroke="#DB5D88"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="M66 108V82c0-8 10-12 12-22 1-5 7-4 6 1-2 9-9 14-9 23v24"
      fill="#99E6E2"
      stroke="#0E8F9C"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {/* Cute pastel seahorse */}
    <path
      d="M68 23c7 0 13 5 13 12 0 5-3 9-7 11-3 2-5 5-4 10 2 8-2 15-8 19-4 3-5 9-1 12 3 2 7 0 7-3 0-2-2-3-4-2"
      fill="#FFD5E5"
      stroke="#FFFFFF"
      strokeWidth="4"
      strokeLinecap="round"
    />
    <path
      d="M68 23c7 0 13 5 13 12 0 5-3 9-7 11-3 2-5 5-4 10 2 8-2 15-8 19-4 3-5 9-1 12 3 2 7 0 7-3 0-2-2-3-4-2"
      fill="#FFD5E5"
      stroke="#D35D8D"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <circle cx="71" cy="32" r="2" fill="#3B234A" />
    {/* Little pearl at base */}
    <circle cx="56" cy="103" r="6" fill="#FFFFFF" stroke="#8BCFE0" strokeWidth="1.5" />
    <circle cx="32" cy="104" r="4.5" fill="#FCE7F3" stroke="#D975A6" strokeWidth="1.3" />
  </svg>
);

export const HeroMermaidSvg: React.FC<{ className?: string }> = ({ className = 'w-28 h-24' }) => (
  <svg viewBox="0 0 180 135" className={className} fill="none" aria-hidden="true">
    {/* Water splash & pearl rock */}
    <ellipse cx="92" cy="112" rx="68" ry="12" fill="#FFFFFF" fillOpacity="0.65" />
    <path
      d="M46 112c8-18 32-24 54-16 14 5 24 11 28 16H46Z"
      fill="#B5E3F0"
      stroke="#76BDD2"
      strokeWidth="1.8"
    />
    {/* Mermaid tail */}
    <path
      d="M84 74c8 12 20 26 8 36-8 6-22 3-31 1-9-1-17 4-23 11 1-11 8-18 17-19-8-5-13-12-13-20 8 4 15 9 20 15 10-3 14-14 14-24h8Z"
      fill="#1BA7BF"
      stroke="#FFFFFF"
      strokeWidth="2.2"
    />
    {/* Flowing mermaid hair */}
    <path
      d="M85 25c-18 2-28 20-21 36 4 9 14 12 18 20 8-8 17-13 28-11 9 2 17-3 22-11-9 2-17-4-20-12-4-12-14-23-27-22Z"
      fill="#58CBE0"
      stroke="#FFFFFF"
      strokeWidth="2"
    />
    {/* Silhouette upper body */}
    <circle cx="88" cy="34" r="9.5" fill="#FFE6DD" stroke="#E0A59B" strokeWidth="1.4" />
    <path d="M81 44c3 10 3 20 1 28h12c1-9 0-18-3-28h-10Z" fill="#FFE6DD" />
    <path d="M81 51c4 3 9 3 12 0" stroke="#1BA7BF" strokeWidth="4.5" strokeLinecap="round" />
    {/* Floating bubbles */}
    <circle cx="32" cy="48" r="6" fill="#FFFFFF" fillOpacity="0.72" stroke="#FFFFFF" strokeWidth="1.5" />
    <circle cx="44" cy="34" r="3.5" fill="#FFFFFF" fillOpacity="0.82" />
    <circle cx="145" cy="42" r="7" fill="#FFFFFF" fillOpacity="0.72" stroke="#FFFFFF" strokeWidth="1.5" />
    <circle cx="158" cy="60" r="4" fill="#FFFFFF" fillOpacity="0.82" />
  </svg>
);

export const PearlPotionSvg: React.FC<{ className?: string }> = ({ className = 'w-20 h-20' }) => (
  <svg viewBox="0 0 100 112" className={`${className} sticker-frame`} fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="bottleGlass" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
        <stop offset="55%" stopColor="#E4F7FD" stopOpacity="0.82" />
        <stop offset="100%" stopColor="#8FD9EC" stopOpacity="0.88" />
      </radialGradient>
      <radialGradient id="pearlCore" cx="38%" cy="32%" r="62%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="55%" stopColor="#FDE7F3" />
        <stop offset="100%" stopColor="#C7EBF6" />
      </radialGradient>
    </defs>
    {/* Cork */}
    <rect x="40" y="8" width="20" height="14" rx="4" fill="#F2C89B" stroke="#C59363" strokeWidth="2" />
    {/* Neck */}
    <rect x="37" y="20" width="26" height="10" rx="5" fill="#F2FBFE" stroke="#85C7DA" strokeWidth="2" />
    {/* Ribbon bow */}
    <path d="M36 27c-8-4-12 2-7 6 4 3 8 0 11-3" fill="#F9A8D4" stroke="#DB2777" strokeWidth="1.6" />
    <path d="M64 27c8-4 12 2 7 6-4 3-8 0-11-3" fill="#F9A8D4" stroke="#DB2777" strokeWidth="1.6" />
    <circle cx="50" cy="27" r="3.5" fill="#F9A8D4" stroke="#DB2777" strokeWidth="1.5" />
    {/* Bottle body */}
    <circle cx="50" cy="64" r="31" fill="url(#bottleGlass)" stroke="#FFFFFF" strokeWidth="3.5" />
    <circle cx="50" cy="64" r="29" stroke="#85C7DA" strokeWidth="1.4" />
    {/* Glowing Pearl inside */}
    <circle cx="50" cy="66" r="14.5" fill="url(#pearlCore)" stroke="#DFC7DF" strokeWidth="1.5" />
    <circle cx="45" cy="61" r="3.5" fill="#FFFFFF" opacity="0.95" />
    {/* Small shell & bubbles */}
    <circle cx="32" cy="54" r="3" fill="#FFFFFF" opacity="0.85" />
    <circle cx="67" cy="51" r="2.2" fill="#FFFFFF" opacity="0.85" />
    <path d="M17 94c4-9 15-9 19 0H17Z" fill="#FCE7F3" stroke="#EC4899" strokeWidth="1.5" />
    <path d="M64 94c4-8 14-8 18 0H64Z" fill="#CCFBF1" stroke="#0D9488" strokeWidth="1.5" />
  </svg>
);

export const WaterCausticsBackdrop: React.FC = () => (
  <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
    {/* Top sunlit water surface ripples */}
    <svg viewBox="0 0 1440 240" preserveAspectRatio="none" className="w-full h-48 opacity-70">
      <path
        d="M0 100 Q 240 22 480 92 T 960 88 T 1440 98 L 1440 0 L 0 0 Z"
        fill="#FFFFFF"
        fillOpacity="0.52"
      />
      <path
        d="M0 138 Q 280 72 560 124 T 1120 118 T 1440 132"
        fill="none"
        stroke="#6EDCEF"
        strokeOpacity="0.55"
        strokeWidth="2.8"
      />
      <path
        d="M0 172 Q 320 120 640 160 T 1280 155 T 1440 166"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.78"
        strokeWidth="2.2"
      />
    </svg>

    {/* Bottom underwater light caustics */}
    <svg
      viewBox="0 0 1440 180"
      preserveAspectRatio="none"
      className="absolute bottom-0 inset-x-0 w-full h-36 opacity-55"
    >
      <path
        d="M0 110 Q 180 55 360 110 T 720 105 T 1080 115 T 1440 95 L 1440 180 L 0 180 Z"
        fill="#FFFFFF"
        fillOpacity="0.45"
      />
      <path
        d="M0 135 Q 240 85 480 130 T 960 128 T 1440 132"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.82"
        strokeWidth="2.5"
      />
    </svg>

    {/* Floating translucent pearl bubbles */}
    <svg viewBox="0 0 1440 900" className="absolute inset-0 w-full h-full opacity-75">
      {[
        { cx: 185, cy: 138, r: 10 },
        { cx: 218, cy: 114, r: 6 },
        { cx: 710, cy: 88, r: 13 },
        { cx: 748, cy: 116, r: 7 },
        { cx: 1215, cy: 152, r: 11 },
        { cx: 1252, cy: 184, r: 6 },
        { cx: 104, cy: 520, r: 9 },
        { cx: 1335, cy: 480, r: 11 },
        { cx: 1365, cy: 518, r: 5 },
        { cx: 430, cy: 825, r: 8 },
        { cx: 1050, cy: 832, r: 9 },
      ].map((b, idx) => (
        <g key={idx}>
          <circle
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill="#E0F9FF"
            fillOpacity="0.6"
            stroke="#FFFFFF"
            strokeWidth="1.8"
          />
          <circle
            cx={b.cx - b.r * 0.3}
            cy={b.cy - b.r * 0.3}
            r={Math.max(1.5, b.r * 0.28)}
            fill="#FFFFFF"
          />
        </g>
      ))}
    </svg>
  </div>
);
