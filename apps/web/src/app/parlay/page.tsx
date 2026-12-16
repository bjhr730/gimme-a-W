import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { ParlayBuilder, ParlayNotes } from "@/components/parlay-builder";
import { PARLAY_MIN_LEGS, parlayBoard, type ParlayTicket } from "@/lib/queries";
import { parseDateParam } from "@/lib/format";

export const revalidate = 300;
export const metadata = {
  title: "Parlay of the day",
  description: "The likeliest calls of the day, as one ticket and as one per league.",
};

function dayLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Keeps the board's order, which already runs day by day. */
function groupByDay(tickets: ParlayTicket[]): { day: string; tickets: ParlayTicket[] }[] {
  const days: { day: string; tickets: ParlayTicket[] }[] = [];
  for (const t of tickets) {
    const last = days[days.length - 1];
    if (last && last.day === t.day) last.tickets.push(t);
    else days.push({ day: t.day, tickets: [t] });
  }
  return days;
}

export default async function ParlayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const start = parseDateParam(date);
  const days = groupByDay(await parlayBoard(start));

  return (
    <>
      <PageTitle
        eyebrow="Most likely to happen"
        title="Parlay of the day"
        aside={
          <Link href="/models" className="label text-xs text-pitch">
            How the models do →
          </Link>
        }
      />

      {days.length === 0 ? (
        <p className="max-w-[70ch] text-ink-2">
          No parlay yet. A ticket needs {PARLAY_MIN_LEGS} legs, and no day in the next week
          has a league with that many calls worth making — which is what a break in the
          fixture list looks like. Try the{" "}
          <Link href="/" className="text-pitch">
            day&apos;s games
          </Link>{" "}
          in the meantime.
        </p>
      ) : (
        <div className="space-y-8">
          {days.map(({ day, tickets }) => (
            <section key={day}>
              <h2 className="display mb-3 text-xl font-extrabold leading-none">
                {dayLabel(day)}
              </h2>
              <div className="space-y-4">
                {tickets.map((t) => (
                  <ParlayBuilder
                    key={`${day}-${t.slug ?? "all"}`}
                    legs={t.legs}
                    day={t.day}
                    league={t.league ?? "Every league"}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {days.length > 0 && <ParlayNotes />}
    </>
  );
}
