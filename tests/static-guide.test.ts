import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const { homepage, version } = JSON.parse(readFileSync('package.json', 'utf8'));

describe.each(['index.html', 'docs/index.html'])('Static guide in %s', (path) => {
  const html = readFileSync(path, 'utf8');
  const body = html.split('<body>')[1].split('</body>')[0]
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const text = body.replace(/<[^>]+>/g, '').replace(/\s/g, '');
  const schemas = Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ([, json]) => JSON.parse(json));

  it('provides a bilingual first screen and guide without script content', () => {
    expect(text.length).toBeGreaterThanOrEqual(900);
    expect(body).toContain('id="root"');
    expect(body.match(/<h1\b/g)).toHaveLength(1);
    expect(body).toContain('lang="en"');
    expect(body).toContain('lang="zh-CN"');
  });

  it('identifies the same app and preview in search and social metadata', () => {
    const app = schemas.find(schema => schema['@type'] === 'SoftwareApplication');
    expect(app).toMatchObject({ '@context': 'https://schema.org', url: homepage, softwareVersion: version });
    expect(html).toContain('rel="canonical" href="' + homepage + '"');
    expect(html).toContain('property="og:url" content="' + homepage + '"');
    expect(html).toContain('property="og:image" content="' + app.image + '"');
    expect(html).toContain('name="twitter:image" content="' + app.image + '"');
  });

  it('keeps the FAQ schema and both visible translations in sync', () => {
    const faq = schemas.find(schema => schema['@type'] === 'FAQPage');
    const entries = Array.from(body.matchAll(/<dt>(.*?)<\/dt>\s*<dd>(.*?)<\/dd>/gs));
    expect(entries.length).toBeGreaterThanOrEqual(2);
    expect(faq.mainEntity).toHaveLength(entries.length);
    for (const [, name, answer] of entries) {
      expect(faq.mainEntity).toContainEqual(expect.objectContaining({
        '@type': 'Question', name,
        acceptedAnswer: { '@type': 'Answer', text: answer },
      }));
    }
  });
});
