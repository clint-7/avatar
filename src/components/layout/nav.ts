import type { UserRole } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  roles?: UserRole[];
  badge?: "unread";
  exact?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Journey",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard", exact: true },
      { href: "/avatar", label: "Avatar studio", icon: "avatar" },
      { href: "/feed", label: "Feed", icon: "feed" },
      { href: "/achievements", label: "My achievements", icon: "award", exact: true },
      { href: "/achievements/new", label: "Submit achievement", icon: "plus" },
      { href: "/skills", label: "Skill tree", icon: "skills" },
      { href: "/missions", label: "Missions", icon: "target" },
    ],
  },
  {
    title: "Compete & connect",
    items: [
      { href: "/leaderboard", label: "Leaderboard", icon: "trophy" },
      { href: "/discover", label: "Discover people", icon: "users" },
      { href: "/compare", label: "Compare", icon: "scale" },
      { href: "/notifications", label: "Notifications", icon: "bell", badge: "unread" },
    ],
  },
  {
    title: "Staff",
    items: [
      { href: "/reviews", label: "Review queue", icon: "clipboard", roles: ["reviewer", "admin"] },
      { href: "/admin", label: "Admin console", icon: "shield", roles: ["admin"] },
      { href: "/admin/moderation", label: "Moderation", icon: "flag", roles: ["moderator", "admin"] },
    ],
  },
];

export function visibleSections(role: UserRole): NavSection[] {
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((section) => section.items.length > 0);
}
