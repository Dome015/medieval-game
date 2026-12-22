// ------------------------------------------------------------------
// What the player carries: the rules, without the picture (that is
// js/inventory-ui.js; what lies on the ground is js/drops.js).
//
//   slots 0..23    the pack: anything
//   slots 24..28   quick access, for the right hand: things to hold only
//   slot  29       the left hand: things to hold, but for those that take
//                  the right one (`primary`, as weapons are)
//
// A slot holds { item, count } or null. How many of a thing go together
// is the item's own `stack` (js/items.js), 10 if it does not say.
//
//   Game.inventory.add("apple", 3)   put away; returns how many did not fit
//   Game.inventory.take("apple", 1)  use up; returns how many there were
//   Game.inventory.count("apple")
//   Game.inventory.click(slot, split, quickly)   a click in the open pack
//   Game.inventory.select(k), .turn(+1 | -1)     the quick slot in hand
//   Game.inventory.inHand            { right, left }: item names or null
//
// A map can say what the player starts with:
//   inventory: { pack: [["gold", 50], ["rope"]], quick: ["knife", null,
//                "lantern"], left: null, selected: 0 }
// ------------------------------------------------------------------
(function () {
  "use strict";

  const PACK = 24, QUICK = 5, LEFT = PACK + QUICK;
  const slots = new Array(LEFT + 1).fill(null);
  let carried = null;  // on the pointer, while the pack is open
  let selected = 0;    // 0..4
  let version = 0;     // goes up with every change: time to draw it again

  function limit(item) { return Game.items[item].stack || 10; }
  // Whether a thing may go in a slot: hands and quick access take only
  // what can be held, the left hand only what either hand can.
  function fits(item, slot) {
    const def = Game.items[item];
    return slot < PACK || (!!def.build && !(slot === LEFT && def.primary));
  }

  // Moves as many as will go from a stack onto a slot.
  function pour(from, slot, most) {
    const there = slots[slot];
    if (!fits(from.item, slot) || (there && there.item !== from.item)) return 0;
    const n = Math.min(from.count, most || Infinity, limit(from.item) - (there ? there.count : 0));
    if (n <= 0) return 0;
    if (there) there.count += n; else slots[slot] = { item: from.item, count: n };
    from.count -= n;
    version++;
    return n;
  }

  function add(item, count) {
    const left = { item: item, count: count == null ? 1 : count };
    // Onto what there is of it already, then free places: the pack
    // first, then quick access. (The left hand is for you to fill.)
    slots.forEach(function (s, i) { if (s && s.item === item) pour(left, i); });
    for (let i = 0; i < LEFT && left.count > 0; i++) if (!slots[i]) pour(left, i);
    return left.count;
  }

  function count(item) {
    return slots.reduce(function (sum, s) { return sum + (s && s.item === item ? s.count : 0); }, 0);
  }

  function take(item, n) {
    let left = n == null ? 1 : n;
    const wanted = left;
    for (let i = 0; i <= LEFT && left > 0; i++) {
      const s = slots[i];
      if (!s || s.item !== item) continue;
      const k = Math.min(left, s.count);
      s.count -= k; left -= k;
      if (!s.count) slots[i] = null;
      version++;
    }
    return wanted - left;
  }

  // A click on a slot. Left button: pick up, put down, or swap. Right
  // button (`split`): pick up half, or put down one. With Shift
  // (`quickly`): straight across, between the pack and the hands.
  // Returns "picked", "placed", "swapped", "refused" or null.
  function click(slot, split, quickly) {
    const there = slots[slot];
    if (quickly && !carried) return there ? across(slot) : null;
    if (!carried) {
      if (!there) return null;
      const n = split ? Math.ceil(there.count / 2) : there.count;
      carried = { item: there.item, count: n };
      there.count -= n;
      if (!there.count) slots[slot] = null;
      version++;
      return "picked";
    }
    if (!fits(carried.item, slot)) return "refused";
    if (pour(carried, slot, split ? 1 : 0)) {
      if (!carried.count) carried = null;
      return "placed";
    }
    if (there.item === carried.item) return null; // full already
    slots[slot] = carried;
    carried = there;
    version++;
    return "swapped";
  }
  function across(slot) {
    const s = slots[slot], from = slot < PACK ? PACK : 0, to = slot < PACK ? LEFT + 1 : PACK;
    if (!fits(s.item, from)) return "refused";
    for (let pass = 0; pass < 2; pass++) { // (onto the same kind first)
      for (let i = from; i < to && s.count; i++) if (!!slots[i] === !pass) pour(s, i);
    }
    if (s.count) return "refused";
    slots[slot] = null;
    version++;
    return "placed";
  }

  // Let go of what is on the pointer (all of it, or n): returns it.
  function letGo(n) {
    if (!carried) return null;
    const out = { item: carried.item, count: Math.min(carried.count, n || Infinity) };
    carried.count -= out.count;
    if (!carried.count) carried = null;
    version++;
    return out;
  }

  function select(k) {
    selected = ((k % QUICK) + QUICK) % QUICK;
    version++;
  }

  function fill(start) {
    slots.fill(null);
    carried = null;
    const put = function (slot, what) {
      if (!what) return;
      const list = [].concat(what);
      if (!Game.items[list[0]]) { console.warn("inventory: no item called " + list[0]); return; }
      if (!fits(list[0], slot)) { console.warn("inventory: " + list[0] + " cannot go in slot " + slot); return; }
      slots[slot] = { item: list[0], count: Math.min(list[1] || 1, limit(list[0])) };
    };
    (start.pack || []).slice(0, PACK).forEach(function (w, i) { put(i, w); });
    (start.quick || []).slice(0, QUICK).forEach(function (w, i) { put(PACK + i, w); });
    put(LEFT, start.left);
    select(start.selected || 0);
  }

  Game.inventory = {
    PACK: PACK, QUICK: QUICK, LEFT: LEFT,
    slots: slots,
    get carried() { return carried; },
    get selected() { return selected; },
    get version() { return version; },
    get inHand() {
      const r = slots[PACK + selected], l = slots[LEFT];
      return { right: r ? r.item : null, left: l ? l.item : null };
    },
    add: add, take: take, count: count, fits: fits, limit: limit,
    click: click, letGo: letGo, select: select, fill: fill,
    turn: function (by) { select(selected + by); },
  };
})();
