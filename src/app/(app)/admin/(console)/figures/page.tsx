import type { Metadata } from "next";
import type { PublicFigure } from "@/lib/types";
import { listPublicFigures, getPublicFigureBySlug, listClaims } from "@/server/services/public-figures";
import { listCategories } from "@/server/services/taxonomy";
import { FiguresManager } from "@/components/admin/figures-manager";
import { ClaimsManager } from "@/components/admin/claims-manager";

export const metadata: Metadata = { title: "Figures & claims" };

export default async function AdminFiguresPage() {
  const [firstPage, categories, claims] = await Promise.all([
    listPublicFigures({ limit: 60, offset: 0 }),
    listCategories(),
    listClaims("all"),
  ]);

  // listPublicFigures caps at 60 per page; fetch a second page if the directory grows.
  let slugs = firstPage.items.map((f) => f.slug);
  if (firstPage.total > slugs.length) {
    const second = await listPublicFigures({ limit: 60, offset: 60 });
    slugs = [...slugs, ...second.items.map((f) => f.slug)];
  }
  const figures = (await Promise.all(slugs.map((slug) => getPublicFigureBySlug(slug)))).filter((f): f is PublicFigure => Boolean(f));

  const pendingClaims = claims.filter((c) => c.verificationStatus === "pending").length;

  return (
    <div className="flex flex-col gap-8">
      <section>
        <div className="mb-4">
          <h2 className="font-display text-xl font-bold tracking-tight">Benchmark profiles</h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
            Curated profiles of famous people with sourced milestones and estimated XP. These are illustrations of the scale, not members: they never appear on
            leaderboards, are clearly labelled as unofficial estimates, and anyone can submit a claim that you review manually.
          </p>
        </div>
        <FiguresManager figures={figures} categories={categories} />
      </section>

      <section id="claims" className="scroll-mt-24">
        <div className="mb-4">
          <h2 className="font-display text-xl font-bold tracking-tight">
            Ownership claims {pendingClaims > 0 ? <span className="ml-1 align-middle text-sm font-semibold text-warning">({pendingClaims} pending)</span> : null}
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
            Claims submitted from public profile pages. Approving links the profile to the claimant&apos;s account and marks it claimed &amp; verified; claiming
            never turns the estimated score into member XP.
          </p>
        </div>
        <ClaimsManager claims={claims} />
      </section>
    </div>
  );
}
