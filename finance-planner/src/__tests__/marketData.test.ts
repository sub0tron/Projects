import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCoinMarkets, getFredSeries, getStockQuote } from '../services/marketDataService';
import { clearApiCache } from '../services/apiCache';

afterEach(() => {
  vi.unstubAllGlobals();
  clearApiCache();
});

describe('market data fallback', () => {
  it('falls back to labelled sample data when the Finnhub key is missing', async () => {
    const r = await getStockQuote('SPY');
    expect(r.status).toBe('sample');
    expect(r.data.c).toBeGreaterThan(0);
    expect(r.reason).toMatch(/No finnhub API key/);
  });

  it('returns live CoinGecko data and serves it from cache within the TTL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', current_price: 100000, market_cap: 2e12, total_volume: 5e10, circulating_supply: 19.9e6, max_supply: 21e6, price_change_percentage_24h: 1 }]), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const a = await getCoinMarkets(['bitcoin']);
    expect(a.status).toBe('live');
    expect(a.data.bitcoin.current_price).toBe(100000);
    const b = await getCoinMarkets(['bitcoin']);
    expect(b.status).toBe('live');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('serves stale cache on HTTP 429 when forced', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify([{ id: 'solana', symbol: 'sol', name: 'Solana', current_price: 150, market_cap: 1, total_volume: 1, circulating_supply: 1, max_supply: null, price_change_percentage_24h: 0 }]))));
    await getCoinMarkets(['solana']);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 429 })));
    const r = await getCoinMarkets(['solana'], { force: true });
    expect(r.status).toBe('stale');
    expect(r.data.solana.current_price).toBe(150);
  });

  it('FRED without a key uses sample series', async () => {
    const r = await getFredSeries('DGS10');
    expect(r.status).toBe('sample');
    expect(r.citation.url).toBe('https://fred.stlouisfed.org/series/DGS10');
  });
});
