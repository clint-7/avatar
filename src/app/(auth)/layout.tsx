import Link from "next/link";
import { Logo } from "@/components/logo";
import { CelebrationHost } from "@/components/celebration-host";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />
      <div className="pointer-events-none absolute -top-48 left-1/2 h-[560px] w-[860px] -translate-x-1/2 rounded-full bg-primary/25 blur-[130px]" />
      <div className="pointer-events-none absolute -bottom-56 right-0 h-[420px] w-[420px] rounded-full bg-accent/10 blur-[120px]" />
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo href="/" />
        <Link href="/" className="text-sm text-muted transition-colors hover:text-foreground">
          ← Back to home
        </Link>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6">{children}</main>
      <CelebrationHost />
    </div>
  );
}
