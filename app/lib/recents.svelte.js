/* 🧭 Start Launchpad recents (#109): the saved list, on this browser only (localStorage jp.recents.v1).
   Every read and write is in try/catch, so a full or blocked storage just means no recents. Known limit:
   Safari can wipe site storage after about 7 days of Safari use without a visit unless the app is on the
   Home Screen (the fix is #87, slice 4). */
import { RECENTS_KEY, tidy, add, setPin, keep, remove, tiles, pinCount, MAX_PINS } from './recents.js';

function load() { try { return tidy(JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]')); } catch (e) { return []; } }

class Recents {
  list = $state(load());
  tiles = $derived(tiles(this.list));
  pins = $derived(pinCount(this.list));
  full = $derived(this.pins >= MAX_PINS);

  #save() {
    try {
      if (this.list.length) localStorage.setItem(RECENTS_KEY, JSON.stringify(this.list));
      else localStorage.removeItem(RECENTS_KEY);
    } catch (e) {}
  }
  /* A guided pick: a starter ('starter:<id>'), a Quick Find ('find:<id>') or a tapped start in the walk ('walk:<pick>-<id>'). Never free talk. */
  add(item) { this.list = add(this.list, item); this.#save(); }
  /* false when a 5th pin needs a swap first. */
  pin(id, on, swap = '') {
    const next = setPin(this.list, id, on, swap);
    if (!next) return false;
    this.list = next; this.#save(); return true;
  }
  keep(item, swap = '') {
    const next = keep(this.list, item, swap);
    if (!next) return false;
    this.list = next; this.#save(); return true;
  }
  remove(id) { this.list = remove(this.list, id); this.#save(); }
  /* Undo a remove or a clear: those tiles come back where they were (the grid sorts by time), next to any newer pick. */
  putBack(gone) { this.list = tidy([...this.list, ...gone.filter((g) => !this.list.some((r) => r.id === g.id))]); this.#save(); }
  clear() { this.list = []; this.#save(); }
}

export const recents = new Recents();
