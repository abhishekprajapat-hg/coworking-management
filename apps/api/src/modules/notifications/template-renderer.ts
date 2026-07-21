const tokenPattern = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;

function lookupVariable(variables: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((current, key) => {
    if (current && typeof current === "object" && key in current) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, variables);
}

export function escapeTemplateValue(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderTemplate(template: string, variables: Record<string, unknown>): string {
  return template.replace(tokenPattern, (_match, path: string) =>
    escapeTemplateValue(lookupVariable(variables, path)),
  );
}
