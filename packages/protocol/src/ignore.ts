interface Rule { negated: boolean; regex: RegExp }

function globRegex(pattern: string): RegExp {
  const directoryOnly = pattern.endsWith("/");
  const anchored = pattern.startsWith("/") || pattern.slice(0, -1).includes("/");
  const value = pattern.replace(/^\/+|\/+$/g, "");
  let source = "";
  for (let index = 0; index < value.length; index++) {
    const char = value[index]!;
    if (char === "*" && value[index + 1] === "*") {
      source += ".*";
      index++;
      if (value[index + 1] === "/") index++;
    } else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else source += /[\\^$.|+()[\]{}]/.test(char) ? `\\${char}` : char;
  }
  return new RegExp(`${anchored ? "^" : "(^|.*/)"}${source}${directoryOnly ? "(/|$)" : "(/.*)?$"}`);
}

export class IgnoreRules {
  private readonly rules: Rule[];

  constructor(patterns: string[]) {
    this.rules = patterns.flatMap((pattern) => {
      const trimmed = pattern.trim();
      if (!trimmed || trimmed.startsWith("#")) return [];
      const negated = trimmed.startsWith("!");
      return [{ negated, regex: globRegex(negated ? trimmed.slice(1) : trimmed) }];
    });
  }

  ignores(path: string): boolean {
    let ignored = false;
    for (const rule of this.rules) if (rule.regex.test(path)) ignored = !rule.negated;
    return ignored;
  }
}
