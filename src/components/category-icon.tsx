import {
  Briefcase,
  Cpu,
  Dumbbell,
  GraduationCap,
  HeartHandshake,
  Palette,
  Rocket,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  "graduation-cap": GraduationCap,
  cpu: Cpu,
  rocket: Rocket,
  dumbbell: Dumbbell,
  palette: Palette,
  "heart-handshake": HeartHandshake,
  briefcase: Briefcase,
  users: Users,
};

export function CategoryIcon({ icon, className, style }: { icon: string; className?: string; style?: React.CSSProperties }) {
  const Icon = ICONS[icon] ?? Sparkles;
  return <Icon className={cn("size-4", className)} style={style} aria-hidden="true" />;
}

export function CategoryChip({
  name,
  icon,
  color,
  className,
}: {
  name: string;
  icon: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", className)}
      style={{ color, borderColor: `${color}40`, backgroundColor: `${color}14` }}
    >
      <CategoryIcon icon={icon} className="size-3" />
      {name}
    </span>
  );
}
