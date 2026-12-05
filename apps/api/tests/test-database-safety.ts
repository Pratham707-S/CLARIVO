export function assertSafeDestructiveTestDatabase(): void {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  let databaseName = "";
  try {
    databaseName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("Destructive integration tests require a valid DATABASE_URL.");
  }
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(new URL(databaseUrl).hostname);
  const isTestDatabase = /(^|[_-])test($|[_-])/i.test(databaseName) || /test$/i.test(databaseName);
  if (!isLocal || !isTestDatabase)
    throw new Error("Refusing destructive integration tests: DATABASE_URL must point to a local *_test database.");
}
