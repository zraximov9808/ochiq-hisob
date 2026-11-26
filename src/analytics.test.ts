import { describe, expect, it, vi } from 'vitest';
import { startAnalytics } from './analytics';

describe('visit statistics', () => {
  it('counts visits in the Vercel build', () => {
    const load = vi.fn();
    expect(startAnalytics(true, load)).toBe(true);
    expect(load).toHaveBeenCalledOnce();
    expect(load.mock.calls[0][0]).toMatchObject({ mode: 'production' });
  });

  it('loads nothing elsewhere (GitHub Pages, local runs, tests)', () => {
    const load = vi.fn();
    expect(startAnalytics(false, load)).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });

  it('sends the page address without its query or hash', () => {
    const load = vi.fn();
    startAnalytics(true, load);
    const beforeSend = load.mock.calls[0][0].beforeSend;
    expect(beforeSend({ type: 'pageview', url: 'https://ochiq-hisob.vercel.app/?a=1#x' })).toEqual({
      type: 'pageview',
      url: 'https://ochiq-hisob.vercel.app/',
    });
  });
});
