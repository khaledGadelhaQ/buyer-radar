/** Returns the URL only when it is http(s); anything else is never turned into a link. */
export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** "https://www.a.example/about/" -> "a.example/about" */
export function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/$/, '');
    return u.hostname.replace(/^www\./, '') + path;
  } catch {
    return url;
  }
}

export function ExtLink({ href, children, className = '' }: { href: string; children?: React.ReactNode; className?: string }) {
  const safe = safeHref(href);
  const label = children ?? shortUrl(href);
  if (!safe) return <span className={className}>{label}</span>;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" className={`link ${className}`}>
      {label}
    </a>
  );
}
