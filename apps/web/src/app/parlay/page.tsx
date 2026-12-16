import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { ParlayBuilder, ParlayDay, ParlayNotes } from "@/components/parlay-builder";
import {
  PARLAY_MIN_LEGS,
  PARLAY_WINDOW_DAYS,
  parlayBoard,
  type ParlayTicket,
} from "@/lib/queries";
import { parseDateParam } from "@/lib/format";

export const revalidate = 300;
export const metadata = {
  title: "Parlay of the week",
  description: "A week of tickets: the likeliest calls of each day, and one per league.",
};

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function dayLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export default async function ParlayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const start = parseDateParam(date);
  const tickets = await parlayBoard(start);

  const byDay = new Map<string, ParlayTicket[]>();
  for (const t of tickets) {
    const held = byDay.get(t.day);
    if (held) held.push(t);
    else byDay.set(t.day, [t]);
  }
  // The whole window, not just the days that came back with something, so the
  // quiet days in between are visible rather than silently skipped.
  const days = Array.from({ length: PARLAY_WINDOW_DAYS }, (_, i) => addDays(start, i));

  return (
    <>
      <PageTitle
        eyebrow="Most likely to happen"
        title="Parlay of the week"
        aside={
          <Link href="/models" className="label text-xs text-pitch">
            How the models do →
          </Link>
        }
      />

      {tickets.length === 0 ? (
        <p className="max-w-[70ch] text-ink-2">
          No parlay this week. A ticket needs {PARLAY_MIN_LEGS} legs, and no day in the next
          week has a league with that many calls worth making — which is what a break in the
          fixture list looks like. Try the{" "}
          <Link href="/" className="text-pitch">
            day&apos;s games
          </Link>{" "}
          in the meantime.
        </p>
      ) : (
        <>
          <p className="mb-2 max-w-[70ch] text-sm text-ink-2">
            Pick a day for its tickets, then a ticket for its legs.
          </p>
          <div className="border-t border-line">
            {days.map((day) => {
              const forDay = byDay.get(day) ?? [];
              return (
                <ParlayDay key={day} label={dayLabel(day)} count={forDay.length}>
                  {forDay.map((t) => (
                    <ParlayBuilder
                      key={`${day}-${t.slug ?? "all"}`}
                      legs={t.legs}
                      day={t.day}
                      league={t.league ?? "Every league"}
                    />
                  ))}
                </ParlayDay>
              );
            })}
          </div>
          <ParlayNotes />
        </>
      )}
    </>
  );
}
