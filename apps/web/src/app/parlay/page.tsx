import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { ParlayBuilder, ParlayNotes, ParlayWeek } from "@/components/parlay-builder";
import {
  PARLAY_FLOOR_LEGS,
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

function parts(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  const opts = { timeZone: "UTC" } as const;
  return {
    label: d.toLocaleDateString("en-US", {
      ...opts,
      weekday: "long",
      month: "long",
      day: "numeric",
    }),
    weekday: d.toLocaleDateString("en-US", { ...opts, weekday: "short" }),
    dayNum: String(d.getUTCDate()),
  };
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
  // quiet days in between stay visible rather than being silently skipped.
  const days = Array.from({ length: PARLAY_WINDOW_DAYS }, (_, i) => {
    const day = addDays(start, i);
    const forDay = byDay.get(day) ?? [];
    return {
      key: day,
      ...parts(day),
      count: forDay.length,
      content: forDay.map((t) => (
        <ParlayBuilder
          key={`${day}-${t.slug ?? "all"}`}
          legs={t.legs}
          day={t.day}
          league={t.league ?? "Every league"}
        />
      )),
    };
  });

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
          No parlay this week. A ticket needs {PARLAY_FLOOR_LEGS} calls worth making in one
          league on one day, and no day in the next week has them — which is what a break in
          the fixture list looks like. Try the{" "}
          <Link href="/" className="text-pitch">
            day&apos;s games
          </Link>{" "}
          in the meantime.
        </p>
      ) : (
        <>
          <p className="mb-3 max-w-[70ch] text-sm text-ink-2">
            Pick a day, then a ticket for its legs.
          </p>
          <ParlayWeek days={days} />
          <ParlayNotes />
        </>
      )}
    </>
  );
}
