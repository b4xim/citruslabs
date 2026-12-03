export function computeSuspiciousFlags(params: {
  downloads24h: number;
  distinctIps24h: number;
  hasFlaggedEntitlement?: boolean;
  hasDispute?: boolean;
}): string[] {
  const flags: string[] = [];

  if (params.downloads24h >= 30) {
    flags.push(`High 24h downloads (${params.downloads24h})`);
  }
  if (params.distinctIps24h >= 4) {
    flags.push(`Multi-IP sharing (${params.distinctIps24h} IPs/24h)`);
  }
  if (params.hasDispute) {
    flags.push("Disputed order");
  }
  if (params.hasFlaggedEntitlement) {
    flags.push("Entitlement flagged");
  }

  return flags;
}
