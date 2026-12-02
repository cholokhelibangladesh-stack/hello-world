import { useEffect, useState } from "react";
import { Clock, X } from "lucide-react";
import { POSITIONS, TRAITS } from "@/lib/taxonomy";

/**
 * Recognition over recall: an empty search box shows what you searched before and what people
 * usually search for, so nobody has to remember the right words. Recent searches stay on this
 * device only.
 */
const KEY = "ck.recent-searches";
const MAX = 6;

const read = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : []; }
  catch { return []; }
};
const write = (list: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* private mode */ } };

/** Remember a finished search (call with the debounced query). */
export function rememberSearch(q: string) {
  const t = q.trim();
  if (t.length < 2) return;
  write([t, ...read().filter((x) => x.toLowerCase() !== t.toLowerCase())]);
}

const POPULAR = [
  POSITIONS.football[0], POSITIONS.football[4], POSITIONS.football[1], POSITIONS.cricket[1], POSITIONS.cricket[0],
  POSITIONS.basketball[0], TRAITS.football[0], TRAITS.football[1],
].filter(Boolean);

export default function SearchSuggestions({ onPick }: { onPick: (q: string) => void }) {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { setRecent(read()); }, []);

  const remove = (q: string) => { const next = recent.filter((x) => x !== q); setRecent(next); write(next); };
  const chip = "press rounded-full bg-white/15 px-3.5 py-1.5 text-[15px] text-white backdrop-blur-md";

  return (
    <div className="mt-3 space-y-4 rounded-[22px] bg-black/70 p-4 backdrop-blur-xl" data-no-swipe>
      {recent.length > 0 && (
        <section aria-label="Recent searches">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-white/75">Recent</h2>
            <button type="button" onClick={() => { setRecent([]); write([]); }} className="press text-[13px] text-white/75 underline-offset-2 hover:underline">Clear</button>
          </div>
          <ul className="mt-2 flex flex-wrap gap-2">
            {recent.map((q) => (
              <li key={q} className="flex items-center rounded-full bg-white/15 backdrop-blur-md">
                <button type="button" onClick={() => onPick(q)} className="press flex items-center gap-1.5 py-1.5 pl-3 text-[15px] text-white">
                  <Clock className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />{q}
                </button>
                <button type="button" onClick={() => remove(q)} aria-label={`Remove ${q} from recent searches`} className="press grid h-8 w-8 place-items-center text-white/70">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Popular searches">
        <h2 className="text-[13px] font-semibold text-white/75">Try</h2>
        <ul className="mt-2 flex flex-wrap gap-2">
          {POPULAR.map((q) => <li key={q}><button type="button" onClick={() => onPick(q)} className={chip}>{q}</button></li>)}
        </ul>
      </section>
    </div>
  );
}
