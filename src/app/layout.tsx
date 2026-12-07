import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Manrope, Plus_Jakarta_Sans } from "next/font/google";
import "@/styles/globals.css";
import { FeedbackProvider } from "@/components/feedback/FeedbackProvider";
import { AuthProvider } from "@/features/authentication/AuthProvider";
import { StudyEngineProvider } from "@/components/layout/StudyEngineProvider";
import { ThemeEffects } from "@/components/layout/ThemeEffects";
import { CommandPalette } from "@/components/command/CommandPalette";
import { PwaStatus } from "@/components/pwa/PwaStatus";
import { OnboardingDialog } from "@/components/onboarding/OnboardingDialog";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "StudyDock - Find your focus.",
    template: "%s · StudyDock",
  },
  description:
    "StudyDock is an atmospheric study workspace with immersive scenes, precision timers, study planning, and calm analytics.",
  applicationName: "StudyDock",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: [{ url: "/favicon-32.png", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "StudyDock",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0E1114",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark atmospheric ${geist.variable} ${geistMono.variable} ${manrope.variable} ${jakarta.variable}`}
      data-font="geist"
      data-glass="balanced"
      suppressHydrationWarning
    >
      <body>
        <FeedbackProvider>
          <AuthProvider>
            <StudyEngineProvider>
              <ThemeEffects />
              {children}
              <CommandPalette />
              <OnboardingDialog />
              <PwaStatus />
            </StudyEngineProvider>
          </AuthProvider>
        </FeedbackProvider>
      </body>
    </html>
  );
}
