/// <reference types="astro/client" />

// Datos por petición que llena src/middleware.ts.
declare namespace App {
  interface Locals {
    // Usuario con sesión válida, rol conocido y activo; null en otro caso.
    actor: import('./domain/types').Actor | null;
  }
}
