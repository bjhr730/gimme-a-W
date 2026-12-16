import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { ParlayBuilder } from "@/components/parlay-builder";
import { PARLAY_MIN_LEGS, parlayForToday } from "@/lib/queries";
import { parseDateParam } from "@/lib/format";

export const revalidate = 300;
export const metadata = {
  title: "Parlay of the day",
  description: "The most likely call in each of today's games, stacked into one ticket.",
};

export default async function ParlayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  const start = parseDateParam(date);
  const { day, legs } = await parlayForToday(start);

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
      {legs.length < PARLAY_MIN_LEGS ? (
        <p className="max-w-[70ch] text-ink-2">
          No parlay yet. A ticket needs {PARLAY_MIN_LEGS} legs and no day in the next four
          has that many calls worth making, which is what a break in the fixture list looks
          like. Try the{" "}
          <Link href="/" className="text-pitch">
            day&apos;s games
          </Link>{" "}
          in the meantime.
        </p>
      ) : (
        <ParlayBuilder legs={legs} day={day} />
      )}
    </>
  );
}
