import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaOfflineHelper } from "@/components/PwaOfflineHelper";

export const viewport: Viewport = {
  themeColor: "#006c4a",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "CampusNest — Verified Student Hostels (Zero Scams Guaranteed)",
  description:
    "In-person inspected student hostels, transparent utility costs, and deposits safely held until you inspect the room and get the physical keys.",
  manifest: "/manifest.json",
  openGraph: {
    title: "CampusNest — Verified Student Hostels",
    description: "Find your next campus home. Zero scams. Guaranteed.",
    siteName: "CampusNest",
    locale: "en_GH",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-surface font-body-md text-on-surface antialiased min-h-screen">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-lg focus:bg-secondary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-on-secondary focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-white"
        >
          Skip to main content
        </a>
        {children}
        <PwaOfflineHelper />
      </body>
    </html>
  );
}
