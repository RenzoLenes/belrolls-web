import { describe, expect, it } from 'vitest';
import { canonicalUrl, robotsTxt } from '../../src/lib/seo';

const site = new URL('https://belrolls.com');

describe('canonicalUrl', () => {
  it('canonical de la portada', () => {
    expect(canonicalUrl(site, '/')).toBe('https://belrolls.com/');
  });
});

describe('robotsTxt', () => {
  it('cierra panel y api y apunta al sitemap', () => {
    expect(robotsTxt(site)).toBe(
      'User-agent: *\nDisallow: /panel\nDisallow: /api\nSitemap: https://belrolls.com/sitemap-index.xml\n',
    );
  });
});
