// University of St. Thomas creator bar. Matches the Exit Radar site exactly
// (markup, sizes, colours, order and links); styles live under .credits in globals.css.

const LinkedInIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4v11H3zM9.5 9.75h3.8v1.5h.06c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.77 2.65 4.77 6.1v5.45h-4v-4.83c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.91h-4z"
    />
  </svg>
);

const CREATORS = [
  { name: "Johnny Bezdicek", url: "https://www.linkedin.com/in/jonathan-bezdicek/", major: "Finance & FinTech" },
  { name: "Connor Stoffel", url: "https://www.linkedin.com/in/connor-stoffel-96698a329", major: "Business Administration & Finance" },
  { name: "Colin Norman", url: "https://www.linkedin.com/in/colinedwardnorman/", major: "Finance, Marketing & Business Management" },
  { name: "Vince Radlicz", url: "https://www.linkedin.com/in/vincent-radlicz-74515a259/", major: "Finance & Computer Science" },
];

export default function Credits() {
  return (
    <div className="credits">
      <div className="credits-inner">
        <span className="logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ust-logo.png" alt="University of St. Thomas" width={572} height={121} />
        </span>
        <div>
          <span className="label">Created by</span>
          <ul>
            {CREATORS.map((c) => (
              <li key={c.name}>
                <span className="name">
                  {c.name}
                  <a
                    className="li"
                    href={c.url}
                    target="_blank"
                    rel="noopener"
                    aria-label={`${c.name} on LinkedIn`}
                    title={`${c.name} on LinkedIn`}
                  >
                    <LinkedInIcon />
                  </a>
                </span>
                <span className="major">{c.major}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
