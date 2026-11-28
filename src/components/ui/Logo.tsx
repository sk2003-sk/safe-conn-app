const SK_PATHS = [
  'M478.3 591.6Q478.3 627.7 459.7 656.5Q441.1 685.2 405.3 701.5Q369.4 717.8 320.3 717.8Q261.4 717.8 223.1 695.6Q195.9 679.5 179.0 652.8Q162.0 626.0 162.0 600.8Q162.0 586.1 172.2 575.7Q182.4 565.2 198.1 565.2Q210.9 565.2 219.7 573.4Q228.5 581.5 234.8 597.5Q242.4 616.5 251.2 629.3Q260.0 642.1 276.0 650.3Q292.1 658.6 318.1 658.6Q354.0 658.6 376.4 641.9Q398.8 625.2 398.8 600.2Q398.8 580.4 386.7 568.1Q374.6 555.7 355.5 549.2Q336.3 542.7 304.3 535.4Q261.4 525.3 232.5 511.9Q203.5 498.4 186.6 475.2Q169.6 452.0 169.6 417.5Q169.6 384.7 187.5 359.1Q205.4 333.6 239.4 319.9Q273.3 306.2 319.2 306.2Q355.9 306.2 382.6 315.3Q409.4 324.4 427.0 339.4Q444.7 354.5 452.8 371.1Q461.0 387.6 461.0 403.4Q461.0 417.8 450.8 429.3Q440.6 440.9 425.4 440.9Q411.5 440.9 404.3 433.9Q397.1 427.0 388.7 411.3Q377.9 388.7 362.7 376.1Q347.5 363.5 313.8 363.5Q282.6 363.5 263.4 377.2Q244.3 390.9 244.3 410.2Q244.3 422.1 250.8 430.8Q257.3 439.5 268.7 445.7Q280.1 452.0 291.8 455.5Q303.5 459.1 330.3 465.8Q364.0 473.7 391.3 483.2Q418.6 492.7 437.7 506.3Q456.9 519.9 467.6 540.6Q478.3 561.4 478.3 591.6Z',
  'M603.5 355.1V494.6L761.8 329.5Q773.2 317.6 781.2 311.9Q789.2 306.2 802.5 306.2Q819.9 306.2 830.6 316.4Q841.4 326.5 841.4 341.2Q841.4 358.9 823.2 376.2L725.1 469.1L838.1 630.9Q850.1 647.8 856.0 660.4Q862.0 673.0 862.0 685.0Q862.0 698.3 851.5 708.0Q841.1 717.8 823.2 717.8Q806.3 717.8 795.7 710.6Q785.2 703.4 777.8 691.5Q770.5 679.5 764.8 669.8L669.5 523.1L603.5 586.4V668.7Q603.5 693.7 592.1 705.7Q580.7 717.8 562.8 717.8Q552.5 717.8 543.0 712.4Q533.5 707.0 528.3 697.7Q524.5 690.1 523.7 680.1Q522.9 670.0 522.9 651.0V355.1Q522.9 330.6 533.6 318.4Q544.3 306.2 562.8 306.2Q581.0 306.2 592.2 318.3Q603.5 330.3 603.5 355.1Z',
];

export function Logo({ size = 38, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`logo ${className}`.trim()}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.225),
        backgroundColor: '#020306',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 1024 1024" width={size} height={size}>
        <defs>
          <radialGradient id="logo-bg" cx="18%" cy="10%" r="100%">
            <stop offset="0" stopColor="#1A2742" />
            <stop offset="0.46" stopColor="#090D18" />
            <stop offset="1" stopColor="#020306" />
          </radialGradient>
          <radialGradient id="logo-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#18BFFF" stopOpacity="0.42" />
            <stop offset="0.5" stopColor="#6D55FF" stopOpacity="0.2" />
            <stop offset="1" stopColor="#18BFFF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="logo-frame" x1="110" y1="70" x2="920" y2="950" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#74F7FF" />
            <stop offset="0.42" stopColor="#2EA8FF" />
            <stop offset="1" stopColor="#8B5CF6" />
          </linearGradient>
          <linearGradient id="logo-sk" x1="230" y1="300" x2="850" y2="730" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#A5FBFF" />
            <stop offset="0.34" stopColor="#35D5FF" />
            <stop offset="0.68" stopColor="#3B82F6" />
            <stop offset="1" stopColor="#9B6BFF" />
          </linearGradient>
          <linearGradient id="logo-shine" x1="0" y1="0" x2="0" y2="1024" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="0.38" stopColor="#FFFFFF" stopOpacity="0.12" />
            <stop offset="0.72" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id="logo-tile">
            <rect width="1024" height="1024" rx="230" />
          </clipPath>
        </defs>

        <rect width="1024" height="1024" rx="230" fill="url(#logo-bg)" />
        <g clipPath="url(#logo-tile)">
          <ellipse cx="512" cy="548" rx="470" ry="390" fill="url(#logo-aura)" />
          <path d="M-160 70L390 620L720 1024H1024V790Z" fill="url(#logo-shine)" opacity="0.07" />
          <path d="M70 0H1024V250L760 0Z" fill="#FFFFFF" opacity="0.035" />
        </g>

        <rect x="24" y="24" width="976" height="976" rx="210" fill="none" stroke="url(#logo-frame)" strokeWidth="8" opacity="0.78" />
        <rect x="42" y="42" width="940" height="940" rx="192" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.09" />

        <g transform="translate(0 16)" fill="#000000" opacity="0.48">
          {SK_PATHS.map((path, index) => <path key={`shadow-${index}`} d={path} />)}
        </g>
        <g fill="url(#logo-sk)" fillRule="evenodd">
          {SK_PATHS.map((path, index) => <path key={`fill-${index}`} d={path} />)}
        </g>
        <g fill="none" stroke="url(#logo-shine)" strokeWidth="4" opacity="0.5">
          {SK_PATHS.map((path, index) => <path key={`shine-${index}`} d={path} />)}
        </g>

        <path d="M814 194L825 215L846 226L825 237L814 258L803 237L782 226L803 215Z" fill="#B8FBFF" opacity="0.92" />
      </svg>
    </span>
  );
}
