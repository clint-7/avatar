import { getSessionUser } from "@/server/auth/session";
import { PublicFooter, PublicHeader } from "@/components/layout/public-header";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  return (
    <div className="theme-light flex min-h-dvh flex-col bg-background text-foreground">
      <PublicHeader
        user={user ? { username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl } : null}
      />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
