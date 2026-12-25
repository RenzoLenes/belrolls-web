import type { APIRoute } from 'astro';
import { handleLiveness } from '../../../server/health/health-route';

export const prerender = false;

export const GET: APIRoute = () => handleLiveness();
