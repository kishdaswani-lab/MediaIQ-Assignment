import "server-only";
import postgres from "postgres";

const configuredMessage = "security writer is not configured";

type SecuritySql = ReturnType<typeof postgres>;

const globalForSecurity = globalThis as unknown as {
  mediaiqSecuritySql?: SecuritySql;
};

export function securitySql(): SecuritySql {
  const connection = process.env.MEDIAIQ_SECURITY_DATABASE_URL;

  if (!connection) {
    throw new Error(configuredMessage);
  }

  if (!globalForSecurity.mediaiqSecuritySql) {
    globalForSecurity.mediaiqSecuritySql = openSecurityWriter(connection);
  }

  return globalForSecurity.mediaiqSecuritySql;
}

function openSecurityWriter(connection: string): SecuritySql {
  try {
    return postgres(connection, {
      prepare: false,
      // max 1 is a per-process limit, not a global connection guarantee.
      max: 1,
      idle_timeout: 20,
      connect_timeout: 5,
      onnotice: false,
    });
  } catch {
    throw new Error(configuredMessage);
  }
}
