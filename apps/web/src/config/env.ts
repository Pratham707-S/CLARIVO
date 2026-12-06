export const clientEnv = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000",
  isDevelopment: process.env.NODE_ENV === "development",
  isPlaygroundEnabled: process.env.NODE_ENV !== "production",
} as const;
