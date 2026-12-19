import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaOfflineHelper } from "@/components/PwaOfflineHelper";

export const viewport: Viewport = {
  themeColor: "#006c4a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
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
        {children}
        <PwaOfflineHelper />
      </body>
    </html>
  );
}
