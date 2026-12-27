"use client";

import {
  Award,
  Bell,
  ClipboardCheck,
  Flag,
  GitFork,
  LayoutDashboard,
  PlusCircle,
  Rss,
  Scale,
  ScanFace,
  Shield,
  Target,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  avatar: ScanFace,
  feed: Rss,
  award: Award,
  plus: PlusCircle,
  skills: GitFork,
  target: Target,
  trophy: Trophy,
  users: Users,
  scale: Scale,
  bell: Bell,
  clipboard: ClipboardCheck,
  shield: Shield,
  flag: Flag,
};

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? LayoutDashboard;
  return <Icon className={className} aria-hidden="true" />;
}
