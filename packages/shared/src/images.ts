/**
 * Image URLs users may set (event covers, chronicle photos). Every viewer's
 * browser loads them, so an arbitrary host would work as a tracking pixel.
 * Allowed: the app's own `/images/...` assets, or https on one of these hosts.
 * Until uploads land, this list is the only way to add a host.
 */
export const IMAGE_HOSTS: readonly string[] = ['images.unsplash.com'];

/** Bulgarian error for a URL that fails isAllowedImageUrl. */
export const IMAGE_URL_ERROR = `Снимката трябва да е https:// адрес от ${IMAGE_HOSTS.join(', ')}.`;

export function isAllowedImageUrl(value: string): boolean {
  if (value.startsWith('/')) return /^\/images\/[\w./-]+$/.test(value) && !value.includes('..');
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      IMAGE_HOSTS.includes(url.hostname) &&
      url.port === '' &&
      url.username === '' &&
      url.password === ''
    );
  } catch {
    return false;
  }
}
