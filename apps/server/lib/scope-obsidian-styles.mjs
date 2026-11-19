import postcss from "postcss";

const WORKSPACE = ".sync-hub-workspace";

/** Keep vendored app-level CSS from changing Next.js management pages. */
export function scopeObsidianStyles(css) {
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    if (rule.parent?.type === "atrule" && rule.parent.name === "keyframes") return;
    rule.selectors = rule.selectors.map((selector) => {
      const clean = selector.trim();
      if (clean === ":root" || clean.startsWith(":root[")) return clean.replace(":root", `:root:has(${WORKSPACE})`);
      // Keep the reset scoped without overriding component-level spacing.
      if (clean === "*") return `:where(${WORKSPACE}, ${WORKSPACE} *)`;
      const scoped = clean.replace(/\b(html|body|#root)\b/g, WORKSPACE);
      return scoped.startsWith(WORKSPACE) ? scoped : `${WORKSPACE} ${scoped}`;
    });
  });
  return root.toString();
}
