import originals from '@/data/chattanoogaOriginals.json';
import { CANONICAL_BASE_URL } from '@/config/seoConfig.js';

// Canonical URL for a blog post. Posts copied from the Chattanooga site point at
// the original there, so Google does not treat the two sites as competing copies.
export function blogCanonical(slug) {
  if (originals.slugs.includes(slug)) return `${originals.base}/blog/${slug}`;
  return `${CANONICAL_BASE_URL}/blog/${slug}`;
}
