import cloudinaryAssets from './cloudinaryAssets.json';

const withAutoOptimization = (url) => {
  if (!url || typeof url !== 'string') return url;
  if (url.includes('res.cloudinary.com/') && url.includes('/image/upload/') && !url.includes('/image/upload/f_auto')) {
    return url.replace('/image/upload/', '/image/upload/f_auto,q_auto/');
  }
  return url;
};

// Normalize mapping so lookups work with forward slashes, backslashes, or basenames
const normalizedMap = {};
Object.entries(cloudinaryAssets).forEach(([key, url]) => {
  const optimizedUrl = withAutoOptimization(url);
  const normalizedKey = key.replace(/\\/g, '/');
  normalizedMap[normalizedKey] = optimizedUrl;
  const basename = normalizedKey.split('/').pop();
  if (basename) {
    normalizedMap[basename] = optimizedUrl;
  }
});

/**
 * Returns a high-speed Cloudinary CDN URL, falling back to local source
 */
export function getCloudinaryAsset(assetKey, fallbackUrl = '') {
  if (!assetKey) return fallbackUrl;
  const normalized = String(assetKey).replace(/\\/g, '/');
  const basename = normalized.split('/').pop();
  return normalizedMap[normalized] || normalizedMap[basename] || fallbackUrl;
}

export default normalizedMap;
