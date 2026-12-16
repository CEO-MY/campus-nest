import type { Metadata, Viewport } from "next";
import {
  Inter,
  Plus_Jakarta_Sans,
  Playfair_Display,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";
import { PwaOfflineHelper } from "@/components/PwaOfflineHelper";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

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
    <html
      lang="en"
      className={`${inter.variable} ${plusJakartaSans.variable} ${playfairDisplay.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-surface font-body-md text-on-surface antialiased min-h-screen">
        {children}
        <PwaOfflineHelper />
      </body>
    </html>
  );
}
