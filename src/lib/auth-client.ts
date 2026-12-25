import { createAuthClient } from 'better-auth/react';

// Cliente de Better Auth en el navegador. Usa el mismo origen: /api/auth/*.
export const authClient = createAuthClient();
