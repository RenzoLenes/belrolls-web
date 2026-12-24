import type { APIRoute } from 'astro';
import { robotsTxt } from '../lib/seo';

// Prerenderizado: sale como archivo estático en el build.
export const GET: APIRoute = ({ site }) =>
  new Response(robotsTxt(site!), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
