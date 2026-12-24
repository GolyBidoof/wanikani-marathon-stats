import allowlistData from '../../data-analysis/allowlist.json';

const encoder = new TextEncoder();

function fnv1a32(value: string, offset: number): string {
  let hash = offset >>> 0;
  for (const byte of encoder.encode(value)) {
    hash = (hash ^ byte) >>> 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Stable anonymous person ID used across generated analysis JSON files. */
export function personIdForUsername(username: string): string {
  const normalized = username.trim().toLowerCase();
  return `p_${fnv1a32(normalized, 0x811c9dc5)}${fnv1a32(normalized, 0x050c5d1f)}`;
}

const rawAllowlist = (allowlistData as { allowlist?: unknown }).allowlist;
const allowedPersonIds = new Set(
  Array.isArray(rawAllowlist)
    ? rawAllowlist.filter((value): value is string => typeof value === 'string')
    : [],
);

export function isPersonAllowlisted(personId: string): boolean {
  return allowedPersonIds.has(personId);
}
