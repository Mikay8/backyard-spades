import { ITEMS, LEGACY_ITEM_IDS, boostLabel, currentItemId, effectiveStats, itemById } from '../../constants/items';
import { partnerById } from '../../constants/partners';

describe('item boosts', () => {
  it('raise stats by the item amount, capped at 5', () => {
    const grandma = partnerById('biscuit');
    const tongs = itemById('carrot')!;
    const s = effectiveStats(grandma, tongs);
    expect(s.savesSpades).toBe(Math.min(5, grandma.stats.savesSpades + 3));
    expect(s.wontSteal).toBe(Math.min(5, grandma.stats.wontSteal + 2));
    for (const it of ITEMS) for (const v of Object.values(effectiveStats(grandma, it))) expect(v).toBeLessThanOrEqual(5);
  });

  it('give every wearable item a boost bigger than +1', () => {
    for (const it of ITEMS.filter((i) => !i.once)) {
      expect(Math.max(...Object.values(it.boost))).toBeGreaterThanOrEqual(2);
    }
  });

  it('are listed cheapest first, and pricier items boost at least as much', () => {
    const prices = ITEMS.map((i) => i.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const wear = ITEMS.filter((i) => !i.once);
    const total = (i: (typeof wear)[number]) => Object.values(i.boost).reduce((a, b) => a + b, 0);
    for (let i = 1; i < wear.length; i++) expect(total(wear[i])).toBeGreaterThanOrEqual(total(wear[i - 1]));
  });

  it('label biggest boost first', () => {
    expect(boostLabel(itemById('carrot'))).toBe('+3 Patient, +2 Team Player');
    expect(boostLabel(itemById('specs'))).toBe('+2 Bold, +1 Daredevil');
  });

  it('old item ids from saves move to the new items', () => {
    expect(currentItemId('nose')).toBe('specs');
    expect(currentItemId('lemonade')).toBe('tophat');
    expect(currentItemId('notebook')).toBe('calculator');
    expect(currentItemId('chicken')).toBe('phone');
    expect(currentItemId('tongs')).toBe('carrot');
    expect(currentItemId('sunhat')).toBe('newspaper');
    expect(currentItemId('glasses')).toBe('cake');
    for (const id of Object.values(LEGACY_ITEM_IDS)) expect(itemById(id)).not.toBeNull();
  });
});
