export type SecurityHeader = {
  key: string;
  value: string;
};

const baseHeaders: readonly SecurityHeader[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const hsts: SecurityHeader = {
  key: "Strict-Transport-Security",
  value: "max-age=63072000; includeSubDomains",
};

export function securityHeaders(input: { vercel: boolean }): SecurityHeader[] {
  const headers = baseHeaders.map((header) => ({ ...header }));
  if (input.vercel) {
    headers.push({ ...hsts });
  }
  return headers;
}
