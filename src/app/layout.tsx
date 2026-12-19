import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
});

const sans = Outfit({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "BITRadio",
  description: "A local radio of artists playing near you.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${sans.variable}`}>
        <header className="top">
          <Link href="/" className="brand">
            BITRadio
          </Link>
          <nav>
            <Link href="/">Radio</Link>
            <Link href="/artist">Artists</Link>
            <Link href="/venue">Venues</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
