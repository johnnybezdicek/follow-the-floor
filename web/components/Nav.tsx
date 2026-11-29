"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/play/", label: "Play" },
  { href: "/truth/", label: "The Truth" },
  { href: "/method/", label: "How it works" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <header className="nav">
      <div className="wrap">
        <Link href="/" className="logo">
          <span className="dot" aria-hidden>🏛️</span>
          <span><span className="word">Follow the </span><span style={{ color: "var(--gold)" }}>Floor</span></span>
        </Link>
        <nav aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={path?.startsWith(l.href.replace(/\/$/, "")) ? "active" : ""}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
