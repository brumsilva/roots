import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Local files from design-handoff/fonts (OFL licences kept alongside).
const titan = localFont({ src: "./fonts/TitanOne-Regular.ttf", variable: "--font-titan", display: "swap" });
const dmSans = localFont({
  src: "./fonts/DMSans-Variable.ttf",
  variable: "--font-dm",
  weight: "400 700",
  display: "swap",
});
const dmSerif = localFont({ src: "./fonts/DMSerifDisplay-Regular.ttf", variable: "--font-dm-serif", display: "swap" });
const patrick = localFont({ src: "./fonts/PatrickHand-Regular.ttf", variable: "--font-patrick", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Roots Café", template: "%s · Roots Café" },
  description: "Your Roots stamp cards: coffee, bowls and sandwiches.",
  applicationName: "Roots Café",
  appleWebApp: { capable: true, title: "Roots", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#fcf4e2",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en-IE"
      className={`${titan.variable} ${dmSans.variable} ${dmSerif.variable} ${patrick.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
