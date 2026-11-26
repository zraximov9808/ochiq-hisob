import { inject } from '@vercel/analytics';

/** True only in the build Vercel makes (see vite.config.ts); GitHub Pages and local runs get false. */
declare const __VERCEL__: boolean;

/**
 * Anonymous visit statistics (Vercel Web Analytics: no cookies). Only the page address goes out,
 * stripped of its query and hash; nothing typed into the app ever leaves the browser.
 */
export function startAnalytics(onVercel: boolean = __VERCEL__, load: typeof inject = inject): boolean {
  if (!onVercel) return false;
  load({ mode: 'production', beforeSend: (event) => ({ ...event, url: event.url.split(/[?#]/)[0] }) });
  return true;
}
