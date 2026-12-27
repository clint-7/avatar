import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * AVATAR wordmark: an identity mark (portrait in a rounded frame with a
 * progression spark) next to a wide-tracked uppercase wordmark.
 */
export function Logo({
  className,
  size = "md",
  href = "/",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  href?: string | null;
}) {
  const mark = { sm: "size-7 rounded-[0.55rem]", md: "size-9 rounded-xl", lg: "size-12 rounded-[0.95rem]" }[size];
  const text = { sm: "text-[13px]", md: "text-[17px]", lg: "text-2xl" }[size];
  const inner = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden bg-[linear-gradient(140deg,#b39bff_0%,#7c3aed_36%,#4f46e5_62%,#0ea5e9_100%)] text-white shadow-[0_10px_28px_-10px_rgba(139,92,246,0.95)]",
          mark,
        )}
      >
        <span className="absolute inset-0 bg-[radial-gradient(120%_90%_at_20%_0%,rgba(255,255,255,0.45),transparent_55%)]" />
        <svg viewBox="0 0 32 32" fill="none" className="relative size-[72%]" aria-hidden="true">
          <rect x="5" y="6.5" width="22" height="21" rx="7.5" stroke="currentColor" strokeOpacity="0.42" strokeWidth="1.3" />
          <circle cx="16" cy="14.6" r="3.9" fill="currentColor" />
          <path d="M9.6 24.6c1.1-3.5 3.6-5.2 6.4-5.2s5.3 1.7 6.4 5.2" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M25.6 4.2l.95 2.1 2.1.95-2.1.95-.95 2.1-.95-2.1-2.1-.95 2.1-.95z" fill="#fde68a" />
        </svg>
      </span>
      <span className={cn("flex flex-col leading-none", text)}>
        <span className="font-display font-bold uppercase tracking-[0.2em] text-foreground">AVATAR</span>
      </span>
    </span>
  );
  return href ? (
    <Link href={href} className="inline-flex rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60" aria-label="AVATAR home">
      {inner}
    </Link>
  ) : (
    inner
  );
}
