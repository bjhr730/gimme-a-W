import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { ParlayBuilder } from "@/components/parlay-builder";
import {
  PARLAY_MAX_LEGS,
  PARLAY_MIN_LEGS,
  parlayForToday,
  parlayLeagues,
  parlayLegs,
} from "@/lib/queries";
import { parseDateParam } from "@/lib/format";

export const revalidate = 300;
export const metadata = {
  title: "Parlay of the day",
  description: "The most likely call in each of the day's games, stacked into one ticket.",
};

function dayChip(day: string): string {
  // Composed rather than formatted: en-US renders weekday-plus-day as "19 Sat".
  const d = new Date(`${day}T12:00:00Z`);
  const weekday = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  return `${weekday} ${d.getUTCDate()}`;
}

export default async function ParlayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; league?: string }>;
}) {
  const { date, league } = await searchParams;
  const start = parseDateParam(date);
  const leagues = await parlayLeagues(start);
  // A league's ticket sits on its own matchday, which parlayLeagues has already
  // found -- so the slug is resolved against that list rather than trusted, and
  // the day comes from it instead of from another walk forward through the week.
  const picked = league ? leagues.find((l) => l.slug === league) : undefined;
  const missing = Boolean(league) && !picked;
  const { day, legs } = picked
    ? { day: picked.day, legs: await parlayLegs(picked.day, PARLAY_MAX_LEGS, picked.slug) }
    : missing
      ? { day: start, legs: [] }
      : await parlayForToday(start);
  const keepDate = date ? `&date=${date}` : "";

  return (
    <>
      <PageTitle
        eyebrow={picked?.name ?? (missing ? "By league" : "Most likely to happen")}
        title={picked || missing ? "League parlay" : "Parlay of the day"}
        aside={
          <Link href="/models" className="label text-xs text-pitch">
            How the models do →
          </Link>
        }
      />

      {leagues.length > 0 && (
        <nav aria-label="Parlay by league" className="mb-4 flex flex-wrap gap-1">
          <Link
            href={`/parlay${date ? `?date=${date}` : ""}`}
            className={`label rounded border px-2 py-1 text-[11px] ${
              picked
                ? "border-line-strong text-ink-2 hover:border-pitch hover:text-pitch"
                : "border-pitch bg-pitch-soft text-pitch"
            }`}
          >
            Every league
          </Link>
          {leagues.map((l) => (
            <Link
              key={l.slug}
              href={`/parlay?league=${l.slug}${keepDate}`}
              className={`label rounded border px-2 py-1 text-[11px] ${
                picked?.slug === l.slug
                  ? "border-pitch bg-pitch-soft text-pitch"
                  : "border-line-strong text-ink-2 hover:border-pitch hover:text-pitch"
              }`}
            >
              {l.name} <span className="text-muted">· {dayChip(l.day)}</span>
            </Link>
          ))}
        </nav>
      )}

      {legs.length < PARLAY_MIN_LEGS ? (
        <p className="max-w-[70ch] text-ink-2">
          No parlay yet. A ticket needs {PARLAY_MIN_LEGS} legs and
          {picked || missing ? " this league has no matchday " : " no day "}
          in the next week with that many calls worth making, which is what a break in the
          fixture list looks like.{" "}
          {leagues.length > 0
            ? "One of the leagues above still has a ticket, or try the "
            : "Try the "}
          <Link href="/" className="text-pitch">
            day&apos;s games
          </Link>{" "}
          in the meantime.
        </p>
      ) : (
        <ParlayBuilder legs={legs} day={day} league={picked?.name} />
      )}
    </>
  );
}
