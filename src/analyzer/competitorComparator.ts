import { FullAuditReport } from '../types/audit';

export interface CompetitorComparison {
  target: {
    url: string;
    score: number;
    lcpSeconds: number;
    heading: string;
    schemaCount: number;
  };
  competitor: {
    url: string;
    score: number;
    lcpSeconds: number;
    heading: string;
    schemaCount: number;
  };
  winner: 'target' | 'competitor' | 'tie';
  scoreDelta: number;
  speedAdvantage: string;
  whyTheyAreWinning: string[];
  threeStepsToBeatThem: string[];
}

export function compareCompetitors(
  targetReport: FullAuditReport,
  competitorReport: FullAuditReport
): CompetitorComparison {
  const targetScore = targetReport.scores.overall;
  const compScore = competitorReport.scores.overall;
  const scoreDelta = compScore - targetScore;

  let winner: 'target' | 'competitor' | 'tie' = 'tie';
  if (compScore > targetScore) winner = 'competitor';
  else if (targetScore > compScore) winner = 'target';

  const targetLcp = targetReport.performance.lcpEstimateSeconds;
  const compLcp = competitorReport.performance.lcpEstimateSeconds;

  let speedAdvantage = '';
  if (compLcp < targetLcp) {
    const diff = (targetLcp - compLcp).toFixed(1);
    speedAdvantage = `The competitor's page is estimated to load ${diff}s faster.`;
  } else {
    const diff = (compLcp - targetLcp).toFixed(1);
    speedAdvantage = `Your page is estimated to load ${diff}s faster.`;
  }

  const whyTheyAreWinning: string[] = [];
  const threeStepsToBeatThem: string[] = [];

  if (competitorReport.technical.openGraph.hasCompleteOg && !targetReport.technical.openGraph.hasCompleteOg) {
    whyTheyAreWinning.push('The competitor has complete social preview tags, so shared links show a title and image.');
    threeStepsToBeatThem.push('Add the social preview (Open Graph) tags from your report.');
  }

  if (compLcp < targetLcp) {
    whyTheyAreWinning.push(`The competitor's estimated loading time (LCP) is ${compLcp}s and yours is ${targetLcp}s.`);
    threeStepsToBeatThem.push('Use WebP images and defer scripts that block the page from loading.');
  }

  if (competitorReport.technical.technical.hasJsonLd && !targetReport.technical.technical.hasJsonLd) {
    whyTheyAreWinning.push('The competitor has structured data, which Google can use for richer search results.');
    threeStepsToBeatThem.push(`Add the ${targetReport.archetype.primarySchemaNeeded} structured data from your report to your page <head>.`);
  }

  if (competitorReport.semantics.h1Quality === 'strong' && targetReport.semantics.h1Quality !== 'strong') {
    whyTheyAreWinning.push("The competitor's main heading says clearly what the page is about.");
    threeStepsToBeatThem.push(`Change your H1 to "${targetReport.semantics.recommendedH1}" so it names your topic.`);
  }

  if (whyTheyAreWinning.length === 0) {
    whyTheyAreWinning.push('We found no clear advantage for this competitor in these checks.');
    threeStepsToBeatThem.push('Write pages that answer specific questions your customers search for.');
  }

  return {
    target: {
      url: targetReport.targetUrl,
      score: targetScore,
      lcpSeconds: targetLcp,
      heading: targetReport.semantics.currentH1 || '(None)',
      schemaCount: targetReport.technical.technical.existingSchemas.length,
    },
    competitor: {
      url: competitorReport.targetUrl,
      score: compScore,
      lcpSeconds: compLcp,
      heading: competitorReport.semantics.currentH1 || '(None)',
      schemaCount: competitorReport.technical.technical.existingSchemas.length,
    },
    winner,
    scoreDelta,
    speedAdvantage,
    whyTheyAreWinning,
    threeStepsToBeatThem: threeStepsToBeatThem.slice(0, 3),
  };
}
