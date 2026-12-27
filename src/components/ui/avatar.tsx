import * as React from "react";
import Image from "next/image";
import {
  ACCESSORIES,
  BACKGROUNDS,
  FRAMES,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFITS,
  SKIN_TONES,
  parseAvatar,
  renderConfig,
  type AvatarConfig,
} from "@/lib/avatar";
import { cn, initials } from "@/lib/utils";

const SIZES = {
  xs: "size-6 text-[10px]",
  sm: "size-8 text-[11px]",
  md: "size-10 text-sm",
  lg: "size-14 text-base",
  xl: "size-20 text-xl",
  "2xl": "size-28 text-3xl",
  "3xl": "size-36 text-4xl",
  "4xl": "size-44 text-5xl",
  "5xl": "size-56 text-6xl",
  hero: "size-64 text-7xl",
} as const;

export type AvatarSize = keyof typeof SIZES;

export function avatarSizeClass(size: AvatarSize): string {
  return SIZES[size];
}

export interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: AvatarSize;
  className?: string;
  ring?: boolean;
  /** When set with showLevel, overlays an avatar-level badge. */
  level?: number;
  showLevel?: boolean;
  /** Adds a gentle idle float (use on hero / profile avatars, not in dense lists). */
  idle?: boolean;
}

function pick<T extends { id: string }>(list: T[], id: string): T {
  return list.find((o) => o.id === id) ?? list[0];
}

/**
 * The AVATAR identity mark. Server-renderable (no hooks): supports illustrated
 * portraits, private uploaded photos, legacy presets, unlockable frames + effects.
 */
export function Avatar({ name, avatarUrl, size = "md", className, ring = false, level, showLevel = false, idle = false }: AvatarProps) {
  const parsed = parseAvatar(avatarUrl);
  const photo = parsed.kind === "photo" ? parsed : null;
  const photoConfig = photo ? { frame: photo.frame, effect: photo.effect } : null;
  const fallback = renderConfig(avatarUrl, parsed.kind === "empty" ? name || "avatar" : undefined);
  const config: AvatarConfig = photoConfig ? { ...renderConfig("preset:violet").config, ...photoConfig } : fallback.config;
  const background = pick(BACKGROUNDS, config.background);
  const isPhoto = Boolean(photo);

  return (
    <span className={cn("relative inline-flex shrink-0 select-none", SIZES[size], className)} aria-hidden="true">
      <AvatarAura effect={config.effect} />
      <span
        className={cn(
          "relative block size-full rounded-full",
          ring && "ring-2 ring-white/25 ring-offset-2 ring-offset-background",
          idle && "avatar-idle",
        )}
      >
        <span
          className="absolute inset-0 overflow-hidden rounded-full"
          style={{ backgroundImage: background.css, backgroundColor: "#0b0b18" }}
        >
          {isPhoto && photo ? (
            <Image
              src={`/api/avatar/photo/${photo.userId}?v=${photo.version}`}
              alt=""
              width={160}
              height={160}
              unoptimized
              loading="lazy"
              className="size-full object-cover"
            />
          ) : (
            <AvatarPortrait config={config} />
          )}
          {/* soft inner edge for depth */}
          <span className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14),inset_0_-10px_20px_-8px_rgba(0,0,0,0.45)]" />
        </span>
        <AvatarFrame frame={config.frame} />
        <AvatarEffectOverlay effect={config.effect} />
      </span>
      {showLevel && level ? (
        <span
          className={cn(
            "absolute -bottom-1 -right-1 z-10 inline-flex items-center justify-center rounded-full border border-white/25 bg-[linear-gradient(135deg,#7c3aed,#38bdf8)] font-display font-bold leading-none text-white shadow-[0_6px_16px_-6px_rgba(0,0,0,0.8)]",
            size === "xs" || size === "sm" ? "min-w-4 px-1 py-0.5 text-[8px]" : "min-w-5 px-1.5 py-1 text-[10px]",
          )}
        >
          {size === "xs" || size === "sm" ? level : `Lv ${level}`}
        </span>
      ) : null}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Aura + effect overlays
// ---------------------------------------------------------------------------

function AvatarAura({ effect }: { effect: string }) {
  if (effect === "none") return null;
  if (effect === "glow") {
    return (
      <span
        className="avatar-glow pointer-events-none absolute -inset-[14%] rounded-full"
        style={{ background: "radial-gradient(circle, rgba(139,92,246,0.65) 0%, rgba(56,189,248,0.25) 45%, transparent 72%)", filter: "blur(6px)" }}
      />
    );
  }
  if (effect === "pulse") {
    return (
      <>
        <span className="avatar-glow pointer-events-none absolute -inset-[10%] rounded-full border-2 border-primary/55" />
        <span className="avatar-glow pointer-events-none absolute -inset-[20%] rounded-full border border-accent/35" style={{ animationDelay: "1.2s" }} />
      </>
    );
  }
  if (effect === "aurora") {
    return (
      <span
        className="avatar-spin pointer-events-none absolute -inset-[12%] rounded-full opacity-70"
        style={{ background: "conic-gradient(from 0deg, #34d399, #38bdf8, #c084fc, #fb7185, #34d399)", filter: "blur(9px)" }}
      />
    );
  }
  if (effect === "stellar") {
    return (
      <span
        className="avatar-glow pointer-events-none absolute -inset-[16%] rounded-full"
        style={{ background: "radial-gradient(circle, rgba(251,191,36,0.55) 0%, rgba(192,132,252,0.35) 40%, transparent 72%)", filter: "blur(7px)" }}
      />
    );
  }
  return null;
}

const SPARKLE_POSITIONS = [
  { x: "86%", y: "6%", s: 1.15, d: "0s" },
  { x: "2%", y: "30%", s: 0.8, d: "0.9s" },
  { x: "78%", y: "78%", s: 0.9, d: "1.6s" },
  { x: "-4%", y: "72%", s: 0.7, d: "0.5s" },
  { x: "40%", y: "-8%", s: 0.75, d: "2.1s" },
];

function AvatarEffectOverlay({ effect }: { effect: string }) {
  if (effect !== "sparkle" && effect !== "stellar") return null;
  const positions = effect === "stellar" ? SPARKLE_POSITIONS : SPARKLE_POSITIONS.slice(0, 3);
  const color = effect === "stellar" ? "#fde68a" : "#e9e2ff";
  return (
    <>
      {positions.map((p, i) => (
        <svg
          key={i}
          viewBox="-6 -6 12 12"
          className="avatar-sparkle pointer-events-none absolute z-10 overflow-visible"
          style={{ left: p.x, top: p.y, width: `${9 * p.s}%`, height: `${9 * p.s}%`, animationDelay: p.d }}
        >
          <path d="M0 -5 L1.1 -1.1 L5 0 L1.1 1.1 L0 5 L-1.1 1.1 L-5 0 L-1.1 -1.1 Z" fill={color} />
        </svg>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------

function AvatarFrame({ frame }: { frame: string }) {
  const option = pick(FRAMES, frame);
  if (option.id === "none") return null;
  const { from, to } = option;
  const shared = "pointer-events-none absolute -inset-[9%] size-[118%] overflow-visible";

  if (option.id === "orbit") {
    return (
      <svg viewBox="0 0 120 120" className={shared} fill="none">
        <circle cx="60" cy="60" r="56.5" stroke={from} strokeOpacity="0.45" strokeWidth="1.4" />
        <g className="avatar-spin" style={{ transformOrigin: "60px 60px" }}>
          <path d="M 13 82 A 56 56 0 0 1 96 15" stroke={to} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="101" cy="23" r="3.2" fill={to} />
        </g>
        <circle cx="19" cy="82" r="2" fill={from} />
      </svg>
    );
  }
  if (option.id === "pulse") {
    return (
      <svg viewBox="0 0 120 120" className={shared} fill="none">
        <circle cx="60" cy="60" r="56" stroke={from} strokeWidth="2.6" strokeOpacity="0.9" />
        <circle cx="60" cy="60" r="56" stroke={to} strokeWidth="6" strokeOpacity="0.22" className="avatar-glow" />
        <circle cx="60" cy="60" r="51" stroke={to} strokeWidth="1" strokeDasharray="2 5" strokeOpacity="0.7" />
      </svg>
    );
  }
  if (option.id === "laurel") {
    return (
      <svg viewBox="0 0 120 120" className={shared} fill="none">
        <path d="M21 90 A 55 55 0 0 1 33 28" stroke={from} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M99 90 A 55 55 0 0 0 87 28" stroke={to} strokeWidth="2.2" strokeLinecap="round" />
        <g fill={from}>
          <ellipse cx="17" cy="70" rx="3.4" ry="1.8" transform="rotate(-66 17 70)" />
          <ellipse cx="17" cy="54" rx="3.4" ry="1.8" transform="rotate(-82 17 54)" />
          <ellipse cx="21" cy="39" rx="3.4" ry="1.8" transform="rotate(-100 21 39)" />
          <ellipse cx="29" cy="26" rx="3.4" ry="1.8" transform="rotate(-120 29 26)" />
        </g>
        <g fill={to}>
          <ellipse cx="103" cy="70" rx="3.4" ry="1.8" transform="rotate(66 103 70)" />
          <ellipse cx="103" cy="54" rx="3.4" ry="1.8" transform="rotate(82 103 54)" />
          <ellipse cx="99" cy="39" rx="3.4" ry="1.8" transform="rotate(100 99 39)" />
          <ellipse cx="91" cy="26" rx="3.4" ry="1.8" transform="rotate(120 91 26)" />
        </g>
      </svg>
    );
  }
  if (option.id === "circuit") {
    return (
      <svg viewBox="0 0 120 120" className={shared} fill="none">
        <circle cx="60" cy="60" r="56" stroke={from} strokeWidth="1.4" strokeDasharray="12 5 2 5" strokeOpacity="0.85" />
        <g stroke={to} strokeWidth="2.4" strokeLinecap="round">
          <path d="M60 4 v7" />
          <path d="M60 109 v7" />
          <path d="M4 60 h7" />
          <path d="M109 60 h7" />
        </g>
        <g fill={to}>
          <circle cx="60" cy="4" r="2" />
          <circle cx="60" cy="116" r="2" />
          <circle cx="4" cy="60" r="2" />
          <circle cx="116" cy="60" r="2" />
        </g>
      </svg>
    );
  }
  if (option.id === "aurora") {
    return (
      <svg viewBox="0 0 120 120" className={shared} fill="none">
        <circle cx="60" cy="60" r="56" stroke={to} strokeWidth="2.2" strokeOpacity="0.9" />
        <g className="avatar-spin" style={{ transformOrigin: "60px 60px" }}>
          <circle cx="60" cy="60" r="59.5" stroke={from} strokeWidth="1.6" strokeDasharray="26 14" strokeOpacity="0.8" />
        </g>
        <circle cx="60" cy="60" r="56" stroke={from} strokeWidth="7" strokeOpacity="0.18" />
      </svg>
    );
  }
  if (option.id === "crown") {
    return (
      <svg viewBox="0 0 120 120" className={shared} fill="none">
        <circle cx="60" cy="60" r="55.5" stroke={from} strokeWidth="2" strokeOpacity="0.95" />
        <circle cx="60" cy="60" r="51" stroke={to} strokeWidth="1" strokeOpacity="0.5" />
        <g>
          <path d="M46 14 L49.5 2 L54 8.5 L60 0.5 L66 8.5 L70.5 2 L74 14 Z" fill={from} stroke={to} strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="60" cy="10.5" r="1.8" fill="#fb7185" />
          <circle cx="52" cy="11.5" r="1.2" fill="#38bdf8" />
          <circle cx="68" cy="11.5" r="1.2" fill="#38bdf8" />
        </g>
      </svg>
    );
  }
  // legend
  return (
    <svg viewBox="0 0 120 120" className={shared} fill="none">
      <circle cx="60" cy="60" r="56" stroke={from} strokeWidth="2.4" strokeOpacity="0.95" />
      <circle cx="60" cy="60" r="51" stroke={to} strokeWidth="1.2" strokeDasharray="2 4" strokeOpacity="0.75" />
      <g fill={to}>
        <path d="M60 0.5 l4 5 -4 5 -4 -5 Z" />
        <path d="M60 109.5 l4 5 -4 5 -4 -5 Z" />
        <path d="M0.5 60 l5 -4 5 4 -5 4 Z" />
        <path d="M109.5 60 l5 -4 5 4 -5 4 Z" />
      </g>
      <circle cx="60" cy="60" r="56" stroke={from} strokeWidth="7" strokeOpacity="0.16" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Illustrated portrait
// ---------------------------------------------------------------------------

function AvatarPortrait({ config }: { config: AvatarConfig }) {
  const skin = pick(SKIN_TONES, config.skin);
  const hairStyle = pick(HAIR_STYLES, config.hair);
  const hair = pick(HAIR_COLORS, config.hairColor);
  const outfit = pick(OUTFITS, config.outfit);
  const accessory = pick(ACCESSORIES, config.accessory).id;
  const background = pick(BACKGROUNDS, config.background).id;

  return (
    <svg viewBox="0 0 120 120" className="absolute inset-0 size-full" aria-hidden="true">
      {/* backdrop detail */}
      {background === "grid" && (
        <g stroke="#93c5fd" strokeOpacity="0.2" strokeWidth="0.6">
          {[20, 40, 60, 80, 100].map((v) => (
            <React.Fragment key={v}>
              <line x1={v} y1="0" x2={v} y2="120" />
              <line x1="0" y1={v} x2="120" y2={v} />
            </React.Fragment>
          ))}
        </g>
      )}
      {(background === "midnight" || background === "nebula" || background === "aurora" || background === "ocean") && (
        <g fill="#ffffff">
          <circle cx="22" cy="22" r="0.9" opacity="0.65" className="avatar-twinkle" />
          <circle cx="98" cy="34" r="0.7" opacity="0.5" />
          <circle cx="90" cy="14" r="1.1" opacity="0.7" className="avatar-twinkle" style={{ animationDelay: "1.2s" }} />
          <circle cx="14" cy="52" r="0.7" opacity="0.45" />
          <circle cx="106" cy="66" r="0.8" opacity="0.5" className="avatar-twinkle" style={{ animationDelay: "2s" }} />
        </g>
      )}
      {(background === "solar" || background === "gold" || background === "prism") && (
        <g stroke="#ffffff" strokeOpacity="0.22" fill="none">
          <circle cx="60" cy="58" r="44" strokeWidth="0.8" />
          <circle cx="60" cy="58" r="56" strokeWidth="0.6" strokeDasharray="2 5" />
        </g>
      )}

      {/* hair volume behind the head */}
      <HairBack style={hairStyle.id} color={hair.base} sheen={hair.sheen} />

      {/* hood back for hoodie */}
      {outfit.id === "hoodie" && (
        <path d="M34 98 C32 78 45 67 60 67 C75 67 88 78 86 98 Z" fill={outfit.base} />
      )}

      {/* neck */}
      <path d="M51 64 h18 v20 c-4 4.5 -14 4.5 -18 0 z" fill={skin.base} />
      <path d="M51 66 c5 4 13 4 18 0 v6 c-5 4 -13 4 -18 0 z" fill={skin.shadow} opacity="0.6" />

      {/* outfit */}
      <Outfit outfit={outfit} />

      {/* ears */}
      <ellipse cx="38.4" cy="54" rx="4.3" ry="5.5" fill={skin.base} />
      <ellipse cx="81.6" cy="54" rx="4.3" ry="5.5" fill={skin.base} />
      <ellipse cx="38.8" cy="54.6" rx="1.8" ry="2.7" fill={skin.shadow} opacity="0.65" />
      <ellipse cx="81.2" cy="54.6" rx="1.8" ry="2.7" fill={skin.shadow} opacity="0.65" />

      {/* head */}
      <path d="M39 48 C39 29.5 49 23.5 60 23.5 C71 23.5 81 29.5 81 48 C81 64.5 73.5 77 60 77 C46.5 77 39 64.5 39 48 Z" fill={skin.base} />
      <path d="M60 23.5 C71 23.5 81 29.5 81 48 C81 64.5 73.5 77 60 77 C67.5 70.5 72.5 60 72.5 46.5 C72.5 34.5 67.5 27.5 60 23.5 Z" fill={skin.shadow} opacity="0.42" />
      <ellipse cx="48" cy="40" rx="7" ry="5" fill={skin.light} opacity="0.4" />

      {/* face */}
      <path d="M45.5 47.4 Q50.5 44.8 55.5 47" stroke="#25253d" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M64.5 47 Q69.5 44.8 74.5 47.4" stroke="#25253d" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <ellipse cx="50.6" cy="53.2" rx="2.15" ry="2.6" fill="#14142a" />
      <ellipse cx="69.4" cy="53.2" rx="2.15" ry="2.6" fill="#14142a" />
      <circle cx="51.4" cy="52.2" r="0.75" fill="#ffffff" opacity="0.92" />
      <circle cx="70.2" cy="52.2" r="0.75" fill="#ffffff" opacity="0.92" />
      <path d="M60 55.5 C59.1 58.7 58.6 60.8 60.2 61.5" stroke={skin.shadow} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <ellipse cx="45.5" cy="62" rx="4" ry="2.3" fill="#ff8fa3" opacity="0.17" />
      <ellipse cx="74.5" cy="62" rx="4" ry="2.3" fill="#ff8fa3" opacity="0.17" />
      <path d="M54.6 67.2 Q60 71.2 65.4 67.2" stroke="#8f3b55" strokeWidth="1.9" fill="none" strokeLinecap="round" />

      {/* hair front */}
      <HairFront style={hairStyle.id} color={hair.base} sheen={hair.sheen} />

      {/* accessory */}
      <Accessory id={accessory} />
    </svg>
  );
}

function Outfit({ outfit }: { outfit: { id: string; base: string; accent: string } }) {
  const collarLine = (
    <path d="M46 88 C52 97 68 97 74 88" fill="none" stroke={outfit.accent} strokeWidth="3" strokeLinecap="round" />
  );
  return (
    <g>
      <path d="M6 124 C9 101 29 91 50 88 C54 95 66 95 70 88 C91 91 111 101 114 124 Z" fill={outfit.base} />
      {/* subtle shoulder shading */}
      <path d="M6 124 C9 101 29 91 50 88 C44 96 34 104 30 124 Z" fill="#000000" opacity="0.16" />
      <path d="M114 124 C111 101 91 91 70 88 C76 96 86 104 90 124 Z" fill="#ffffff" opacity="0.06" />

      {outfit.id === "tee" && collarLine}
      {outfit.id === "hoodie" && (
        <>
          {collarLine}
          <path d="M51 95 C51 102 50 108 48.5 114" stroke={outfit.accent} strokeWidth="1.7" strokeLinecap="round" fill="none" />
          <path d="M69 95 C69 102 70 108 71.5 114" stroke={outfit.accent} strokeWidth="1.7" strokeLinecap="round" fill="none" />
          <circle cx="48.5" cy="114" r="1.6" fill={outfit.accent} />
          <circle cx="71.5" cy="114" r="1.6" fill={outfit.accent} />
          <path d="M32 104 C36 100 42 98 48 97" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="1.4" fill="none" />
        </>
      )}
      {outfit.id === "turtleneck" && (
        <>
          <path d="M48 69 h24 v19 c-4 5.5 -20 5.5 -24 0 z" fill={outfit.base} />
          <path d="M49.5 75 h21 M49.5 80.5 h21" stroke={outfit.accent} strokeWidth="1.2" strokeOpacity="0.75" />
        </>
      )}
      {outfit.id === "blazer" && (
        <>
          <path d="M50 88 L60 117 L70 88 Z" fill={outfit.accent} />
          <path d="M50 88 L39 109 L46 112.5 L57 96 Z" fill={outfit.base} stroke="#ffffff" strokeOpacity="0.16" strokeWidth="0.8" />
          <path d="M70 88 L81 109 L74 112.5 L63 96 Z" fill={outfit.base} stroke="#ffffff" strokeOpacity="0.16" strokeWidth="0.8" />
          <path d="M60 96 L57.5 112 L62.5 112 Z" fill="#8b5cf6" opacity="0.85" />
        </>
      )}
      {outfit.id === "varsity" && (
        <>
          {collarLine}
          <path d="M18 108 C15 114 13 119 12 124" stroke={outfit.accent} strokeWidth="3.2" fill="none" opacity="0.9" />
          <path d="M102 108 C105 114 107 119 108 124" stroke={outfit.accent} strokeWidth="3.2" fill="none" opacity="0.9" />
          <path d="M60 95 v29" stroke="#000000" strokeOpacity="0.3" strokeWidth="1.3" />
          <circle cx="63.5" cy="103" r="1.4" fill={outfit.accent} />
          <circle cx="63.5" cy="109" r="1.4" fill={outfit.accent} />
        </>
      )}
      {outfit.id === "bomber" && (
        <>
          {collarLine}
          <path d="M60 94 v30" stroke="#000000" strokeOpacity="0.35" strokeWidth="1.4" />
          <path d="M17 110 C15 115 14 120 13 124 M103 110 C105 115 106 120 107 124" stroke={outfit.accent} strokeWidth="2.6" fill="none" opacity="0.85" />
          <path d="M46 91 L48 103 L52 93 Z M74 91 L72 103 L68 93 Z" fill={outfit.accent} opacity="0.9" />
        </>
      )}
      {outfit.id === "suit" && (
        <>
          <path d="M51 88 L60 114 L69 88 Z" fill={outfit.accent} />
          <path d="M51 88 L39 110 L46 113.5 L58 95 Z" fill={outfit.base} stroke="#ffffff" strokeOpacity="0.22" strokeWidth="0.8" />
          <path d="M69 88 L81 110 L74 113.5 L62 95 Z" fill={outfit.base} stroke="#ffffff" strokeOpacity="0.22" strokeWidth="0.8" />
          <path d="M60 95.5 L52.5 92 L52.5 99 Z M60 95.5 L67.5 92 L67.5 99 Z" fill="#171726" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="0.6" />
          <circle cx="60" cy="95.5" r="1.5" fill="#171726" />
        </>
      )}
      {outfit.id === "monarch" && (
        <>
          <path d="M40 94 C42 80 50 73 60 73 C70 73 78 80 80 94 L73 89 L60 96 L47 89 Z" fill={outfit.base} stroke={outfit.accent} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M44 88 L49 84 M76 88 L71 84" stroke={outfit.accent} strokeWidth="1.2" strokeOpacity="0.8" />
          <path d="M26 97 C34 92 42 90 48 90 M94 97 C86 92 78 90 72 90" stroke={outfit.accent} strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M60 96 v28" stroke={outfit.accent} strokeWidth="1.6" />
          <circle cx="60" cy="106" r="2" fill={outfit.accent} />
          <circle cx="60" cy="113" r="2" fill={outfit.accent} />
          <circle cx="60" cy="120" r="2" fill={outfit.accent} />
        </>
      )}
    </g>
  );
}

function HairBack({ style, color, sheen }: { style: string; color: string; sheen: string }) {
  if (style === "bob") {
    return (
      <g>
        <path d="M31 52 C29 27 45 17 60 17 C75 17 91 27 89 52 L91 76 C85 83 76 85 72 82 L48 82 C44 85 35 83 29 76 Z" fill={color} />
        <path d="M36 44 C36 30 46 22 58 21" stroke={sheen} strokeWidth="1.6" fill="none" strokeOpacity="0.4" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "long") {
    return (
      <g>
        <path d="M33 50 C31 25 45 17 60 17 C75 17 89 25 87 50 C89 72 93 90 87 106 C77 100 70 93 66 84 L54 84 C50 93 43 100 33 106 C27 90 31 72 33 50 Z" fill={color} />
        <path d="M38 50 C37 34 44 24 55 21 M82 50 C83 34 76 24 65 21" stroke={sheen} strokeWidth="1.5" fill="none" strokeOpacity="0.38" strokeLinecap="round" />
        <path d="M33 82 C31 90 31 96 33 102 M87 82 C89 90 89 96 87 102" stroke={sheen} strokeWidth="1.2" fill="none" strokeOpacity="0.3" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "locs") {
    return (
      <g stroke={color} strokeWidth="6" strokeLinecap="round" fill="none">
        <path d="M36 34 C28 48 26 68 28 88" />
        <path d="M43 30 C35 52 35 70 37 90" />
        <path d="M84 34 C92 48 94 68 92 88" />
        <path d="M77 30 C85 52 85 70 83 90" />
        <g stroke={sheen} strokeWidth="1.2" strokeOpacity="0.4">
          <path d="M34 44 C31 56 30 70 31 82" />
          <path d="M86 44 C89 56 90 70 89 82" />
        </g>
      </g>
    );
  }
  if (style === "braids") {
    return (
      <g fill={color}>
        {[
          [35, 58],
          [31.5, 66],
          [28.5, 74],
          [26, 82],
          [24, 90],
        ].map(([cx, cy], i) => (
          <ellipse key={`l${i}`} cx={cx} cy={cy} rx="4" ry="4.6" />
        ))}
        {[
          [85, 58],
          [88.5, 66],
          [91.5, 74],
          [94, 82],
          [96, 90],
        ].map(([cx, cy], i) => (
          <ellipse key={`r${i}`} cx={cx} cy={cy} rx="4" ry="4.6" />
        ))}
        <path d="M22 94 l3 5 M98 94 l-3 5" stroke={sheen} strokeWidth="1.4" strokeLinecap="round" />
      </g>
    );
  }
  return null;
}

function HairFront({ style, color, sheen }: { style: string; color: string; sheen: string }) {
  if (style === "crop") {
    return (
      <g>
        <path d="M38.5 50 C36 30 47 22 60 22 C73 22 84 30 81.5 50 C78 38.5 70 33.5 60 33.5 C50 33.5 42 38.5 38.5 50 Z" fill={color} />
        <path d="M47 31 C53 26.5 67 26.5 73 31" stroke={sheen} strokeWidth="1.7" fill="none" strokeOpacity="0.5" strokeLinecap="round" />
        <path d="M40 45 C40 42 41 40 42.5 38.5 M80 45 C80 42 79 40 77.5 38.5" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "wave") {
    return (
      <g>
        <path d="M37 51 C33.5 30 46 19.5 62 20.5 C75 21.5 85 30 83 49 C80 41 74 36.5 64.5 35.5 C58 42.5 48 44.5 41 42.5 C40 45.5 38.5 48.5 37 51 Z" fill={color} />
        <path d="M45 33 C53 25 68 25 76.5 33.5" stroke={sheen} strokeWidth="2" fill="none" strokeOpacity="0.5" strokeLinecap="round" />
        <path d="M44 40 C54 38 62 34 68.5 28" stroke={sheen} strokeWidth="1.3" fill="none" strokeOpacity="0.4" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "bob") {
    return (
      <g>
        <path d="M37 51 C35 29 47 21 60 21 C73 21 85 29 83 51 C82 42 80 37 76 35 C68 37.5 52 37.5 44 35 C40 37 38 42 37 51 Z" fill={color} />
        <path d="M45 28 C52 23.5 68 23.5 75 28" stroke={sheen} strokeWidth="1.7" fill="none" strokeOpacity="0.45" strokeLinecap="round" />
        <path d="M44 35 C49 37.5 55 38 60 36.5 M76 35 C71 37.5 65 38 60 36.5" stroke={sheen} strokeWidth="1" fill="none" strokeOpacity="0.35" />
      </g>
    );
  }
  if (style === "curls") {
    return (
      <g>
        <g fill={color}>
          <circle cx="45" cy="33" r="9" />
          <circle cx="60" cy="27" r="10" />
          <circle cx="75" cy="33" r="9" />
          <circle cx="38.5" cy="43" r="6.5" />
          <circle cx="81.5" cy="43" r="6.5" />
          <circle cx="52" cy="39" r="5.5" />
          <circle cx="68" cy="39" r="5.5" />
        </g>
        <g fill={sheen} opacity="0.32">
          <circle cx="49" cy="28" r="3.2" />
          <circle cx="63" cy="22" r="3.4" />
          <circle cx="77" cy="29" r="3" />
          <circle cx="41" cy="40" r="2.2" />
        </g>
      </g>
    );
  }
  if (style === "buzz") {
    return (
      <g>
        <path d="M39 48 C37.5 31 48 23.5 60 23.5 C72 23.5 82.5 31 81 48 C77 38.5 70 34.5 60 34.5 C50 34.5 43 38.5 39 48 Z" fill={color} opacity="0.92" />
        <path d="M48 30 C54 26.5 66 26.5 72 30" stroke={sheen} strokeWidth="1.3" fill="none" strokeOpacity="0.45" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "pixie") {
    return (
      <g>
        <path d="M37.5 50 C35 30 47 21 62 21.5 C75 22 84.5 31 82.5 49 C79 41 73 37 66 36 C60 41 50 42 43 39 C40 42 38.5 46 37.5 50 Z" fill={color} />
        <path d="M82 45 C86 49 86.5 55 83.5 60 C83 54.5 82.5 50 80.5 47 Z" fill={color} />
        <path d="M46 32 C54 25.5 67 25 75.5 31.5" stroke={sheen} strokeWidth="1.7" fill="none" strokeOpacity="0.48" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "bun") {
    return (
      <g>
        <circle cx="60" cy="16" r="8.6" fill={color} />
        <path d="M54 13 C57 10 63 10 66 13" stroke={sheen} strokeWidth="1.5" fill="none" strokeOpacity="0.5" strokeLinecap="round" />
        <path d="M38.5 50 C36 31 47 22 60 22 C73 22 84 31 81.5 50 C79 39.5 71 34 60 34 C49 34 41 39.5 38.5 50 Z" fill={color} />
        <path d="M40 44 C41 39 44 35 48 32.5" stroke={sheen} strokeWidth="1.5" fill="none" strokeOpacity="0.45" strokeLinecap="round" />
        <path d="M70 30 C75 33 78 38 80 44" stroke={sheen} strokeWidth="1.3" fill="none" strokeOpacity="0.35" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "locs") {
    return (
      <g>
        <path d="M38.5 50 C36 30 47 22 60 22 C73 22 84 30 81.5 50 C79 39 71 33.5 60 33.5 C49 33.5 41 39 38.5 50 Z" fill={color} />
        <g stroke={color} strokeWidth="4.6" strokeLinecap="round" fill="none">
          <path d="M41 38 C38 46 37 54 38 61" />
          <path d="M79 38 C82 46 83 54 82 61" />
        </g>
        <path d="M47 30 C54 25.5 67 25.5 74 30.5" stroke={sheen} strokeWidth="1.5" fill="none" strokeOpacity="0.45" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "braids") {
    return (
      <g>
        <path d="M38.5 50 C36 31 47 22 60 22 C73 22 84 31 81.5 50 C78 40 70 35 60 35 C50 35 42 40 38.5 50 Z" fill={color} />
        <path d="M60 22 V35" stroke={sheen} strokeWidth="1.2" strokeOpacity="0.5" />
        <path d="M47 29 C51 27 55 26.5 58 26.5 M73 29 C69 27 65 26.5 62 26.5" stroke={sheen} strokeWidth="1.4" fill="none" strokeOpacity="0.45" strokeLinecap="round" />
      </g>
    );
  }
  // long
  return (
    <g>
      <path d="M37.5 50 C35 29 47 21 61 21 C74 22 85 30 82.5 50 C81.5 59 78.5 65.5 74 70 C77.5 59 77.5 48 73 40.5 C66 35.5 56 35.5 50 37.5 C44 42.5 41.5 53 43.5 67 C39.5 61.5 37.5 56.5 37.5 50 Z" fill={color} />
      <path d="M45 32 C53 25 68 25 76 32.5" stroke={sheen} strokeWidth="1.8" fill="none" strokeOpacity="0.48" strokeLinecap="round" />
      <path d="M48 37 C55 35 63 34 70 36" stroke={sheen} strokeWidth="1.2" fill="none" strokeOpacity="0.35" strokeLinecap="round" />
    </g>
  );
}

function Accessory({ id }: { id: string }) {
  if (id === "glasses") {
    return (
      <g>
        <g fill="rgba(255,255,255,0.08)" stroke="#ece9ff" strokeWidth="1.5">
          <rect x="42.8" y="48.8" width="14.2" height="9.6" rx="3.4" />
          <rect x="63" y="48.8" width="14.2" height="9.6" rx="3.4" />
        </g>
        <path d="M57 53.2 h6 M42.8 52 L38 50.4 M77.2 52 L82 50.4" stroke="#ece9ff" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <path d="M45.5 51.5 l3.5 3.5 M65.7 51.5 l3.5 3.5" stroke="#ffffff" strokeWidth="1" strokeOpacity="0.55" strokeLinecap="round" />
      </g>
    );
  }
  if (id === "shades") {
    return (
      <g>
        <path d="M42 50.2 H57.6 V53.2 C57.6 57 55 59 51.8 59 H47.8 C44.4 59 42 56.8 42 53.2 Z" fill="#0c0c1b" />
        <path d="M78 50.2 H62.4 V53.2 C62.4 57 65 59 68.2 59 H72.2 C75.6 59 78 56.8 78 53.2 Z" fill="#0c0c1b" />
        <path d="M42 50.2 H57.6 M62.4 50.2 H78 M57.6 52 H62.4" stroke="#0c0c1b" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <path d="M45.4 52.2 L49.5 52.2 M65.8 52.2 L69.9 52.2" stroke="#8b5cf6" strokeWidth="1" strokeOpacity="0.8" strokeLinecap="round" />
        <path d="M42 50.6 L38 49.6 M78 50.6 L82 49.6" stroke="#0c0c1b" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    );
  }
  if (id === "earrings") {
    return (
      <g>
        <circle cx="37.4" cy="61.5" r="2" fill="#fbbf24" />
        <circle cx="82.6" cy="61.5" r="2" fill="#fbbf24" />
        <circle cx="36.8" cy="60.9" r="0.6" fill="#fff7d6" />
        <circle cx="82" cy="60.9" r="0.6" fill="#fff7d6" />
      </g>
    );
  }
  if (id === "headphones") {
    return (
      <g>
        <path d="M33.5 48 C33.5 22 86.5 22 86.5 48" fill="none" stroke="#ece9ff" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="28" y="44" width="9.5" height="15.5" rx="4.4" fill="#ece9ff" />
        <rect x="82.5" y="44" width="9.5" height="15.5" rx="4.4" fill="#ece9ff" />
        <rect x="30.4" y="47" width="4.6" height="9.5" rx="2.3" fill="#8b5cf6" />
        <rect x="85" y="47" width="4.6" height="9.5" rx="2.3" fill="#8b5cf6" />
      </g>
    );
  }
  if (id === "chain") {
    return (
      <g>
        <path d="M45 91 C51 104 69 104 75 91" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2.4" />
        <path d="M60 99.5 l4.6 2.6 v4 c0 2.6 -4.6 4.4 -4.6 4.4 s-4.6 -1.8 -4.6 -4.4 v-4 z" fill="#fbbf24" stroke="#7c4a03" strokeWidth="0.7" />
        <path d="M60 101.5 v6.5 M57.8 103.2 h4.4" stroke="#7c4a03" strokeWidth="0.9" strokeLinecap="round" />
      </g>
    );
  }
  if (id === "scarf") {
    return (
      <g>
        <path d="M43 80 C48 88 72 88 77 80 C80 84 78 90.5 72 92.5 C64 96.5 56 96.5 48 92.5 C42 90.5 40 84 43 80 Z" fill="#c2603f" />
        <path d="M45 86 C52 91 68 91 75 86" fill="none" stroke="#f3c39f" strokeWidth="1.6" strokeOpacity="0.8" />
        <path d="M70 90 C77 95 78 105 74 113 L65 110 C69.5 103 69.5 95 66.5 91 Z" fill="#a84c2f" />
        <path d="M67 98 C67 103 66 107 64.5 110" stroke="#f3c39f" strokeWidth="1.2" strokeOpacity="0.6" fill="none" />
      </g>
    );
  }
  return null;
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-dashed border-line-strong px-1.5 py-px text-[9px] font-bold uppercase tracking-[0.12em] text-faint",
        className,
      )}
      title="Demo data seeded for local exploration — not a real member"
    >
      Demo
    </span>
  );
}

/** Compact gradient avatar for legacy call-sites that only need initials. */
export function InitialsAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[#7c3aed] to-[#38bdf8] font-display text-xs font-bold text-white",
        className,
      )}
      aria-hidden="true"
    >
      {initials(name || "?")}
    </span>
  );
}
