export function BrandLogo() {
  return <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" fill="none">
    <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--background-tertiary)" stroke="var(--background-modifier-border)" />
    <path d="M10 11v10M22 11v10M10 16h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="m13 8-3 3 3 3M19 18l3 3-3 3" stroke="var(--interactive-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="10" cy="11" r="2.5" fill="var(--background-secondary)" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="22" cy="21" r="2.5" fill="var(--background-secondary)" stroke="currentColor" strokeWidth="1.5" />
  </svg>;
}
