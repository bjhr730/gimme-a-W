"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import type { ParlayLeg } from "@/lib/queries";
import { LocalTime } from "./local-time";

/** Mirror PARLAY_MIN_LEGS/PARLAY_MAX_LEGS: the query bounds the data, these the control. */
const MIN_LEGS = 6;
const MAX_LEGS = 20;
/** Only stops the slider can reach, so none of them is a dead button. */
const STOPS = [6, 8, 10, 12, 15, 20];

function teamLabel(name: string, short: string | null): string {
  return short ?? name;
}

/** Turn a stored market row into the sentence a person would say out loud. */
export function describeLeg(leg: ParlayLeg): string {
  const home = teamLabel(leg.homeName, leg.homeShort);
  const away = teamLabel(leg.awayName, leg.awayShort);
  const subject = leg.subjectTeamName
    ? teamLabel(leg.subjectTeamName, leg.subjectTeamShort)
    : null;
  const player = leg.playerName ?? "Player";
  const overUnder = leg.selection.startsWith("under") ? "under" : "over";
  // stored as numeric(8,2), so 2.50 comes back where a person writes 2.5
  const raw = leg.line ?? leg.selection.split(" ").pop() ?? "";
  const parsed = Number(raw);
  const number = Number.isFinite(parsed) ? String(parsed) : String(raw);

  switch (leg.market) {
    case "match_result":
    case "win_probability":
      if (leg.selection === "home") return `${home} to win`;
      if (leg.selection === "away") return `${away} to win`;
      return "Draw";
    case "btts":
      return leg.selection === "yes" ? "Both teams to score" : "Both teams not to score";
    case "total_goals":
      return `${overUnder === "over" ? "Over" : "Under"} ${number} goals`;
    case "match_corners":
      return `${overUnder === "over" ? "Over" : "Under"} ${number} corners in the match`;
    case "corners":
      return `${subject ?? home} ${overUnder} ${number} corners`;
    case "shots_on_target":
      return `${subject ?? home} ${overUnder} ${number} shots on target`;
    case "anytime_scorer":
      return `${player} to score`;
    case "anytime_assist":
      return `${player} to assist`;
    case "anytime_td":
      return `${player} to score a touchdown`;
    case "passing_yards":
    case "rushing_yards":
    case "receiving_yards":
      return `${player} ${overUnder} ${number} ${leg.market.split("_")[0]} yards`;
    case "player_shots_on_target":
      return `${player} ${leg.selection === "over 1.5" ? "2+" : "1+"} shots on target`;
    default:
      return `${leg.market.replace(/_/g, " ")} ${leg.selection}`.trim();
  }
}

function pct(p: number): string {
  if (p >= 0.1) return `${(p * 100).toFixed(1)}%`;
  if (p >= 0.001) return `${(p * 100).toFixed(2)}%`;
  return `${(p * 100).toExponential(1)}%`;
}

/** Fair price for a probability, with no bookmaker margin applied. */
function americanFromProbability(p: number): string {
  if (p <= 0 || p >= 1) return "–";
  const decimal = 1 / p;
  const american = decimal >= 2 ? (decimal - 1) * 100 : -100 / (decimal - 1);
  return `${american > 0 ? "+" : ""}${Math.round(american)}`;
}

export function ParlayBuilder({
  legs,
  day,
  league,
}: {
  legs: ParlayLeg[];
  day: string;
  league?: string;
}) {
  const max = Math.min(MAX_LEGS, legs.length);
  // Six is where the slider stops, unless the ticket is shorter than six -- a
  // league with three games has a three-leg ticket and nothing to trim, so the
  // floor drops to meet it rather than the two ends crossing.
  const floor = Math.min(MIN_LEGS, max);
  const adjustable = max > floor;
  // Opens on the whole ticket. The legs arrive in probability order, so the
  // slider only ever trims from the bottom -- dialling it down to six leaves the
  // six likeliest calls, not the first six the query happened to return.
  const [count, setCount] = useState(max);
  // Shut to start: a day can carry half a dozen tickets, and the summary is
  // what you compare them on. The legs are what you read once you have picked.
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const chosen = legs.slice(0, count);
  const combined = chosen.reduce((acc, l) => acc * l.probability, 1);
  const decimal = combined > 0 ? 1 / combined : 0;
  const dayLabel = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <section className="rounded-md border-2 border-pitch/60 bg-surface">
      <h3>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          className="grid w-full gap-3 rounded-md p-4 text-left hover:bg-surface-2/40 sm:grid-cols-[1fr_auto] sm:items-end"
        >
          <div>
            <p className="label text-[11px] text-muted">{league ?? dayLabel}</p>
            <p className="display flex items-center gap-2 text-3xl font-extrabold leading-none">
              {count} legs
              <span
                aria-hidden="true"
                className={`text-xl text-muted transition-transform ${open ? "rotate-90" : ""}`}
              >
                ›
              </span>
            </p>
            <span className="label mt-1 block text-[11px] text-pitch">
              {open ? "Hide legs" : "Show legs"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:w-64">
            <div className="rounded-md bg-surface-2/60 px-3 py-2">
              <dt className="label text-[11px] text-muted">All land</dt>
              <dd className="display tnum text-2xl font-extrabold leading-tight">
                {pct(combined)}
              </dd>
            </div>
            <div className="rounded-md bg-surface-2/60 px-3 py-2">
              <dt className="label text-[11px] text-muted">Fair price</dt>
              <dd className="display tnum text-2xl font-extrabold leading-tight">
                {americanFromProbability(combined)}
              </dd>
              <dd className="tnum text-xs text-ink-2">{decimal.toFixed(2)} decimal</dd>
            </div>
          </dl>
        </button>
      </h3>

      {open && (
        <div id={panelId} className="border-t border-line">
          {adjustable && (
            <div className="px-4 py-3">
              <label className="block">
                <span className="label text-[11px] text-muted">
                  Legs: {floor} to {max}
                </span>
                <input
                  type="range"
                  min={floor}
                  max={max}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="mt-1 w-full accent-[var(--color-pitch,#1f7a4d)]"
                  aria-label={`Number of legs, ${count}`}
                />
              </label>
              <div className="mt-2 flex flex-wrap gap-1">
                {STOPS.filter((n) => n >= floor && n <= max).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCount(n)}
                    className={`label rounded border px-2 py-1 text-[11px] ${
                      n === count
                        ? "border-pitch bg-pitch-soft text-pitch"
                        : "border-line-strong text-ink-2 hover:border-pitch hover:text-pitch"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}

          <ol className="divide-y divide-line">
            {chosen.map((leg, i) => (
              <li key={`${leg.gameId}-${leg.market}-${leg.selection}`} className="px-3 py-2">
                <div className="flex items-baseline gap-2">
                  <span className="display tnum w-6 shrink-0 text-lg font-extrabold text-muted">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/games/${leg.gameId}`} className="block hover:text-pitch">
                      <span className="block text-[15px] font-semibold">{describeLeg(leg)}</span>
                    </Link>
                    <span className="label block text-[11px] text-muted">
                      {teamLabel(leg.awayName, leg.awayShort)} at {teamLabel(leg.homeName, leg.homeShort)}
                      {" · "}
                      {leg.competitionName}
                      {" · "}
                      <LocalTime iso={leg.kickoff.toISOString()} mode="time" />
                    </span>
                  </div>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-2 sm:block">
                      <span
                        className="block h-full bg-pitch"
                        style={{ width: `${Math.round(leg.probability * 100)}%` }}
                      />
                    </span>
                    <span className="tnum w-11 text-right font-semibold">
                      {Math.round(leg.probability * 100)}%
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

export type ParlayWeekDay = {
  /** ISO day, used as the key and the tab's identity. */
  key: string;
  /** "Friday, December 18" -- shown above the panel. */
  label: string;
  /** "Fri" and "18" -- the two lines of the tab itself. */
  weekday: string;
  dayNum: string;
  count: number;
  content: ReactNode;
};

/**
 * The week as a row of days you tab through, rather than a column you scroll.
 *
 * The strip is the whole window, quiet days included: a day with no ticket is
 * still a tab, just not one you can press. Dropping those would make the week
 * look continuous when it is not, and a fixture gap is worth seeing.
 *
 * It opens on the first day that has something, because a tab strip with no
 * selection reads as a page that failed to load. Each day's tickets are rendered
 * by the server and handed over as content, so switching days costs nothing --
 * and the tickets themselves are still shut until you open one.
 */
export function ParlayWeek({ days }: { days: ParlayWeekDay[] }) {
  const [selected, setSelected] = useState(() => days.find((d) => d.count > 0)?.key ?? null);
  const current = days.find((d) => d.key === selected) ?? null;

  return (
    <>
      <div
        role="tablist"
        aria-label="Day"
        className="flex gap-2 overflow-x-auto border-b border-line pb-3"
      >
        {days.map((d) =>
          d.count === 0 ? (
            <div
              key={d.key}
              aria-disabled="true"
              className="flex w-[4.5rem] shrink-0 flex-col items-center rounded-md border border-line px-2 py-2 text-muted opacity-70"
            >
              <span className="label text-[11px]">{d.weekday}</span>
              <span className="display text-xl font-extrabold leading-none">{d.dayNum}</span>
              <span className="label mt-1 text-[10px]">—</span>
            </div>
          ) : (
            <button
              key={d.key}
              type="button"
              role="tab"
              aria-selected={selected === d.key}
              onClick={() => setSelected(d.key)}
              className={`flex w-[4.5rem] shrink-0 flex-col items-center rounded-md border px-2 py-2 ${
                selected === d.key
                  ? "border-pitch bg-pitch-soft text-pitch"
                  : "border-line-strong text-ink-2 hover:border-pitch hover:text-pitch"
              }`}
            >
              <span className="label text-[11px]">{d.weekday}</span>
              <span className="display text-xl font-extrabold leading-none">{d.dayNum}</span>
              <span className="label mt-1 text-[10px]">
                {d.count} {d.count === 1 ? "ticket" : "tickets"}
              </span>
            </button>
          ),
        )}
      </div>

      {current && (
        <div role="tabpanel" className="mt-4">
          <h2 className="display mb-3 text-lg font-extrabold leading-none">{current.label}</h2>
          <div className="space-y-3">{current.content}</div>
        </div>
      )}
    </>
  );
}

/**
 * How the tickets are built. Rendered once a page: it describes every ticket on
 * it, so repeating it under each would be six copies of one paragraph.
 */
export function ParlayNotes() {
  return (
    <p className="mt-6 max-w-[70ch] border-t border-line pt-3 text-xs text-muted">
      Up to {MAX_LEGS} legs, ranked by nothing but how likely each one is, so trimming the
      slider always leaves the likeliest calls; it stops at {MIN_LEGS}, or at the whole
      ticket when that is shorter. One leg per game, because
      two calls on the same match rise and fall together and multiplying them would flatter
      the parlay — which is also what sets a ticket's length, so a league with four games
      worth calling has a four-leg ticket and nothing to trim. At most three legs from any
      one market where there are markets to spare, since legs sharing a market ride one
      model; a league that prices only two markets uses more of them rather than coming up
      short. Calls under 60% are
      left out as too close to a coin flip, and ones above 95% because they add nothing and
      no book prices them. Two caveats on the headline number: legs still share models
      across markets, so if one runs hot they miss together and the true chance is below
      the product shown; and the fair price carries no bookmaker margin, so a real ticket
      pays less. These are model probabilities, not betting advice.
    </p>
  );
}
