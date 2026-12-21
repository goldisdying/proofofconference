/** Ignore a leading "The " when ranking conference names. Leave "A " and "An " in place. */
export function stripLeadingThe(value: string) {
  return String(value || "").toLowerCase().replace(/^the\s+/, "");
}

function rankText(text: string, query: string) {
  if (!query) return 99;
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  if (text.split(/\s+/).some((part) => part.startsWith(query))) return 2;
  if (text.includes(query)) return 3;
  return 99;
}

export function rankMatch(value: string, query: string) {
  const text = String(value || "").toLowerCase();
  const needle = String(query || "").toLowerCase();
  const primary = rankText(text, needle);
  const stripped = stripLeadingThe(text);
  if (stripped === text) return primary;
  return Math.min(primary, rankText(stripped, needle));
}

export function searchSortKey(value: string) {
  return stripLeadingThe(value);
}
