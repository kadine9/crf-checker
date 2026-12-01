import React, { useState } from 'react';

export interface MermaidSticker {
  id: 'tail' | 'shell' | 'nautilus' | 'seahorse' | 'crown' | 'jellyfish';
  name: string;
  src: string;
  alt: string;
  accentColor: string;
  rotation: string;
  bgTone: string;
}

export const MERMAID_STICKERS: MermaidSticker[] = [
  {
    id: 'tail',
    name: 'Mermaid Tail',
    src: '/src/assets/images/sticker_mermaid_tail_1796136675948.jpg',
    alt: 'Iridescent teal mermaid tail die-cut sticker',
    accentColor: '#0D9488',
    rotation: '-rotate-6',
    bgTone: 'bg-[#F4F9F9]',
  },
  {
    id: 'shell',
    name: 'Pearl Shell',
    src: '/src/assets/images/sticker_pearl_shell_1796136676591.jpg',
    alt: 'Glowing pearl scallop seashell die-cut sticker',
    accentColor: '#DB2777',
    rotation: 'rotate-6',
    bgTone: 'bg-[#F4F9F9]',
  },
  {
    id: 'crown',
    name: 'Pearl Tiara',
    src: '/src/assets/images/sticker_mermaid_crown_1796137226990.jpg',
    alt: 'Pastel pearl and sea-glass mermaid tiara die-cut sticker',
    accentColor: '#EC4899',
    rotation: '-rotate-3',
    bgTone: 'bg-[#F7F3F8]',
  },
  {
    id: 'jellyfish',
    name: 'Dreamy Jellyfish',
    src: '/src/assets/images/sticker_jellyfish_pearls_1796137227094.jpg',
    alt: 'Pastel rose-pink and aqua jellyfish die-cut sticker',
    accentColor: '#9333EA',
    rotation: 'rotate-3',
    bgTone: 'bg-[#F7F3F8]',
  },
  {
    id: 'nautilus',
    name: 'Nautilus Coral',
    src: '/src/assets/images/sticker_nautilus_coral_1796136676914.jpg',
    alt: 'Spiral nautilus shell and coral die-cut sticker',
    accentColor: '#0891B2',
    rotation: '-rotate-3',
    bgTone: 'bg-[#F4F9F9]',
  },
  {
    id: 'seahorse',
    name: 'Seahorse Kelp',
    src: '/src/assets/images/sticker_seahorse_kelp_1796136678069.jpg',
    alt: 'Ocean seahorse with sea-kelp die-cut sticker',
    accentColor: '#0D9488',
    rotation: 'rotate-6',
    bgTone: 'bg-[#F4F9F9]',
  },
];

interface StickerBadgeProps {
  sticker: MermaidSticker;
  sizeClass?: string;
  className?: string;
}

export const StickerArtwork: React.FC<StickerBadgeProps> = ({
  sticker,
  sizeClass = 'w-16 h-16',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        className={`${sizeClass} ${className} rounded-full ${sticker.bgTone} border-[3px] border-white flex items-center justify-center sticker-frame`}
        aria-label={sticker.alt}
      >
        <svg viewBox="0 0 48 48" className="w-9 h-9" fill="none">
          <circle cx="24" cy="24" r="18" fill="#FCE7F3" stroke={sticker.accentColor} strokeWidth="2" />
          <path
            d="M15 27c4-7 14-7 18 0M18 21c3-4 9-4 12 0"
            stroke={sticker.accentColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${className} rounded-[22px] overflow-hidden ${sticker.bgTone} border-[3px] border-white sticker-frame shrink-0`}
    >
      <img
        src={sticker.src}
        alt={sticker.alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover select-none"
        draggable={false}
      />
    </div>
  );
};
