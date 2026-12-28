/** Works out the order of the note grid while a card is dragged over it. */

export interface GridOrder {
  pinned: string[];
  others: string[];
}

export interface CardPlace {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Distance from a point to a card, 0 if it lies on the card */
function distance(card: CardPlace, x: number, y: number): number {
  const dx = Math.max(card.left - x, 0, x - card.left - card.width);
  const dy = Math.max(card.top - y, 0, y - card.top - card.height);
  return Math.hypot(dx, dy);
}

/**
 * Put the dragged card in the place its centre is over. The line between the
 * pinned notes and the others decides which of the two it belongs to.
 *
 * @param dividerTop position of the line, null if there is none
 * @returns null if the order stays the same
 */
export function moveInOrder(
  order: GridOrder,
  id: string,
  cards: CardPlace[],
  { x, y }: { x: number; y: number },
  dividerTop: number | null,
): GridOrder | null {
  const from = order.pinned.includes(id) ? 'pinned' : 'others';
  let to: keyof GridOrder = from;
  if (dividerTop !== null) to = y < dividerTop ? 'pinned' : 'others';

  let target: CardPlace | null = null;
  for (const card of cards) {
    if (!order[to].includes(card.id)) continue;
    if (!target || distance(card, x, y) < distance(target, x, y)) target = card;
  }
  if (target?.id === id || (!target && to === from)) return null;

  let index = 0;
  if (target) {
    // Within a section the card takes the place of the other one
    const isBehind = to !== from && x > target.left + target.width / 2;
    index = order[to].indexOf(target.id) + (isBehind ? 1 : 0);
  }
  const without = { pinned: order.pinned.filter((o) => o !== id), others: order.others.filter((o) => o !== id) };
  const list = [...without[to]];
  list.splice(index, 0, id);
  return { ...without, [to]: list };
}
