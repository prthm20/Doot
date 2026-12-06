// Shared by middleware (edge) and server code. Kept free of server-only imports.
export const SESSION_COOKIE = "doot_sid";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
