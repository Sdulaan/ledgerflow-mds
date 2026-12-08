// Small helpers for reading and validating FormData in server actions.
export const text = (fd: FormData, key: string, max = 255): string => String(fd.get(key) ?? '').trim().slice(0, max);
export const optionalText = (fd: FormData, key: string, max = 255): string | null => text(fd, key, max) || null;

/** A validation error whose message is safe to show to the user. */
export class FormError extends Error {}

export const UNAUTHORIZED = { success: false, message: 'Your session has expired. Please sign in again.' } as const;
export const FORBIDDEN = { success: false, message: 'You do not have permission to do that.' } as const;

/** Postgres unique-violation error code. */
export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === '23505';
