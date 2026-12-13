import type { Metadata } from "next";
import "./globals.css";
import AppProvider from "@/components/AppProvider";
import AppFrame from "@/components/AppFrame";

export const metadata: Metadata = {
  title: "TickmeIn – Event Check-in",
  description:
    "Manage event attendees, streamline QR check-ins, and follow live event activity with TickmeIn.",
  icons: {
    icon: [{ url: "/logo.webp", type: "image/webp" }],
    shortcut: "/logo.webp",
    apple: "/logo.webp",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><AppProvider><AppFrame>{children}</AppFrame></AppProvider></body>
    </html>
  );
}
