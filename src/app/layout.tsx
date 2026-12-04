import type { Metadata, Viewport } from "next";
// Self-hosted fonts (no third-party requests): the curated set from lib/theme.ts
import "@fontsource-variable/fraunces";
import "@fontsource-variable/dm-sans";
import "@fontsource/instrument-serif";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/nunito";
import "@fontsource/young-serif";
import "@fontsource-variable/caveat";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";
import { TopBar } from "@/components/TopBar";
import { Toaster } from "@/components/Toaster";
import { APP_NAME } from "@/lib/media";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "A cozy place to share anything you're into with your friends, and actually talk about it.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#FBF7F0", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      </head>
      <body>
        <TopBar />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
