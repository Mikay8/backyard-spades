import { ITEMS, LEGACY_ITEM_IDS, SIGNATURE_ITEM, boostLabel, currentItemId, effectiveStats, itemById } from '../../constants/items';
import { partnerById } from '../../constants/partners';

describe('item boosts', () => {
  it('raise stats by the item amount, capped at 5', () => {
    const grandma = partnerById('oldman');
    const tongs = itemById('nightlight')!;
    const s = effectiveStats(grandma, tongs);
    expect(s.avoidsExtras).toBe(Math.min(5, grandma.stats.avoidsExtras + 3));
    expect(s.leadsStrong).toBe(Math.min(5, grandma.stats.leadsStrong + 2));
    for (const it of ITEMS) for (const v of Object.values(effectiveStats(grandma, it))) expect(v).toBeLessThanOrEqual(5);
  });

  it('give every wearable item a boost bigger than +1', () => {
    for (const it of ITEMS.filter((i) => !i.once && !i.maxAll)) {
      expect(Math.max(...Object.values(it.boost))).toBeGreaterThanOrEqual(2);
    }
  });

  it('each signature item boosts its owner’s lowest stats', () => {
    for (const [pid, iid] of Object.entries(SIGNATURE_ITEM)) {
      const it = itemById(iid)!;
      if (it.once || it.maxAll) continue;
      const stats = partnerById(pid).stats;
      const boosted = Object.keys(it.boost) as (keyof typeof stats)[];
      const rest = (Object.keys(stats) as (keyof typeof stats)[]).filter((k) => !boosted.includes(k));
      expect(boosted).toHaveLength(2);
      for (const b of boosted) for (const r of rest) expect(stats[b]).toBeLessThanOrEqual(stats[r]);
    }
  });

  it('the Wizard Hat maxes every stat for anyone who wears it', () => {
    const collar = itemById('wizardhat')!;
    for (const pid of ['milo', 'kay', 'cheryl']) {
      const s = effectiveStats(partnerById(pid), collar);
      expect(Object.values(s)).toEqual([5, 5, 5, 5, 5, 5]);
    }
    expect(boostLabel(collar)).toBe('All stats maxed');
  });

  it('are listed cheapest first, and pricier items boost at least as much', () => {
    const prices = ITEMS.map((i) => i.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const wear = ITEMS.filter((i) => !i.once);
    const total = (i: (typeof wear)[number]) => (i.maxAll ? 30 : Object.values(i.boost).reduce((a, b) => a + b, 0));
    for (let i = 1; i < wear.length; i++) expect(total(wear[i])).toBeGreaterThanOrEqual(total(wear[i - 1]));
  });

  it('label biggest boost first', () => {
    expect(boostLabel(itemById('nightlight'))).toBe('+3 Precise, +2 Confident');
    expect(boostLabel(itemById('goggles'))).toBe('+2 Daredevil, +1 Bold');
  });

  it('old item ids from saves move to the new items', () => {
    expect(currentItemId('nose')).toBe('goggles');
    expect(currentItemId('lemonade')).toBe('mask');
    expect(currentItemId('notebook')).toBe('cookietin');
    expect(currentItemId('chicken')).toBe('belt');
    expect(currentItemId('tongs')).toBe('nightlight');
    expect(currentItemId('sunhat')).toBe('mouse');
    expect(currentItemId('glasses')).toBe('headphones');
    expect(currentItemId('earplugs')).toBe('headphones');
    expect(currentItemId('collar')).toBe('wizardhat');
    expect(currentItemId('specs')).toBe('goggles');
    expect(currentItemId('stache')).toBe('magnifier');
    expect(currentItemId('newspaper')).toBe('mouse');
    for (const id of Object.values(LEGACY_ITEM_IDS)) expect(itemById(id)).not.toBeNull();
  });
});
