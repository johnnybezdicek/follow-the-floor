import type { Metadata, Viewport } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import Credits from "@/components/Credits";

export const metadata: Metadata = {
  title: "Follow the Floor",
  description: "A game built on real congressional stock disclosures: can you beat the S&P 500 by copying Congress?",
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🏛️</text></svg>" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@600&family=IBM+Plex+Sans:wght@400;600&display=swap"
        />
      </head>
      <body>
        <Credits />
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <div className="wrap">
            <p>
              <strong>Follow the Floor</strong> is a FINC 314 educational project. Not investment advice. A disclosed
              trade does not show illegal trading or access to private information.
            </p>
            <p>
              Disclosure data: U.S. House Clerk &amp; Senate eFD, via the{" "}
              <a href="https://huggingface.co/datasets/austin-starks/congressional-stock-trades">congressional-stock-trades</a>{" "}
              dataset. Under 5 U.S.C. 13107(c) these reports may not be used for commercial purposes, credit decisions or
              soliciting money; this site is non-commercial. Prices: Yahoo Finance. Members: congress-legislators.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
