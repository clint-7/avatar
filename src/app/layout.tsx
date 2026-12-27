import type { Metadata, Viewport } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Toaster } from "sonner";
import { APP_DESCRIPTION, APP_NAME, APP_TAGLINE, APP_TAGLINE_SHORT } from "@/lib/constants";

export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").trim().replace(/\/$/, "")),
  title: {
    default: `${APP_NAME} — ${APP_TAGLINE_SHORT}`,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  keywords: [
    "digital identity",
    "avatar",
    "real-life achievements",
    "verified XP",
    "skill tree",
    "level up in real life",
    "achievement portfolio",
    "leaderboard",
  ],
  openGraph: {
    title: `${APP_NAME} — ${APP_TAGLINE_SHORT}`,
    description: APP_DESCRIPTION,
    siteName: APP_NAME,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${APP_NAME} — ${APP_TAGLINE_SHORT}`,
    description: APP_DESCRIPTION,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#08080d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        {children}
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: "#171724",
              color: "#f5f5fa",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: "14px",
            },
          }}
        />
      </body>
    </html>
  );
}
