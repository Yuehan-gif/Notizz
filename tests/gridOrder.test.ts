import { describe, expect, it } from 'vitest';
import { moveInOrder, type CardPlace } from '@/lib/gridOrder';

/** Zwei Spalten, 100 breit, Zeilen 100 hoch. Trennlinie bei 100. */
const at = (id: string, column: number, top: number): CardPlace => ({ id, left: column * 110, top, width: 100, height: 100 });

describe('Notizen verschieben', () => {
  const order = { pinned: ['p'], others: ['a', 'b', 'c'] };
  const cards = [at('p', 0, 0), at('a', 0, 120), at('b', 1, 120), at('c', 0, 230)];

  it('tauscht innerhalb eines Abschnitts den Platz', () => {
    expect(moveInOrder(order, 'a', cards, { x: 50, y: 280 }, 105)).toEqual({ pinned: ['p'], others: ['b', 'c', 'a'] });
    expect(moveInOrder(order, 'c', cards, { x: 50, y: 170 }, 105)).toEqual({ pinned: ['p'], others: ['c', 'a', 'b'] });
  });

  it('bleibt, solange die Karte über ihrem Platz ist', () => {
    expect(moveInOrder(order, 'a', cards, { x: 60, y: 150 }, 105)).toBeNull();
  });

  it('wechselt zu den angepinnten, davor oder dahinter', () => {
    expect(moveInOrder(order, 'b', cards, { x: 40, y: 50 }, 105)).toEqual({ pinned: ['b', 'p'], others: ['a', 'c'] });
    expect(moveInOrder(order, 'b', cards, { x: 160, y: 98 }, 105)).toEqual({ pinned: ['p', 'b'], others: ['a', 'c'] });
  });

  it('nimmt die einzige angepinnte heraus und wieder zurück', () => {
    const out = moveInOrder(order, 'p', cards, { x: 40, y: 170 }, 105);
    expect(out).toEqual({ pinned: [], others: ['p', 'a', 'b', 'c'] });
    expect(moveInOrder(out!, 'p', [at('p', 0, 20)], { x: 40, y: 2 }, 5)).toEqual(order);
  });
});
