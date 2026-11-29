import { z } from 'zod';

export const LoginCredentials = z.object({
  account: z.string().trim().regex(/^[A-Za-z0-9_]{3,32}$/),
  password: z.string().min(6).max(128),
}).strict();

// Older accounts may contain underscores and can still sign in.
export const RegistrationCredentials = LoginCredentials.extend({
  account: z.string().trim().regex(/^[A-Za-z0-9]{3,32}$/),
});
