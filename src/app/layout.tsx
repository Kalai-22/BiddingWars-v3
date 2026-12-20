import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BIDDING WARS - Cricket's Craziest Auction Ride",
  description: "Cricket's Craziest Auction Ride - Official Live Auction Dashboard",
  icons: {
    icon: "/icon.png",
    shortcut: "/favicon.ico",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
