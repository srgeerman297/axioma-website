// Build-time share images: /og/<page>.png, referenced by og:image / twitter:image in Base.astro.
import type { APIRoute, GetStaticPaths } from 'astro';
import { renderCard } from '../../og/card.mjs';

const CARDS: Record<string, { kicker: string; headline: string }> = {
  index: { kicker: 'AXIOMA Corporate Services · Est. 2022', headline: 'We Are Not The Next Of Them, But The First Of Us' },
  about: { kicker: 'About AXIOMA', headline: 'CIAs, CISAs and CPAs who build controls that hold up' },
  name: { kicker: 'The name', headline: 'AXIOMA: built on first principles' },
  compliance: { kicker: 'Compliance services', headline: 'Regulatory frameworks that fit how you actually work' },
  'risk-management': { kicker: 'Risk management', headline: 'Identify, assess and mitigate risk before an examiner does' },
  audit: { kicker: 'Internal & external audit', headline: 'Independent assurance that strengthens your controls' },
  fintech: { kicker: 'FinTech services', headline: 'KYC/AML automation with governance designed in' },
  solutions: { kicker: 'Solutions', headline: 'Software partnerships that support compliance' },
  'case-studies': { kicker: 'Case studies', headline: 'How we scope, deliver and hand over' },
  'case-artificial-intelligence': { kicker: 'Case study', headline: 'Faster onboarding with AI-supported KYC' },
  courses: { kicker: 'Professional Academy 2027', headline: 'Internal audit, risk, compliance and AI training in Aruba' },
  faq: { kicker: 'FAQ', headline: 'Answers on scope, fees, timelines and how we work' },
  contact: { kicker: 'Contact', headline: 'Book a scoping call or a 30-minute readiness assessment' },
  'understanding-global-trade-shifts-insights-for-arubas-economy': { kicker: 'In the news · March 2025', headline: "Global trade shifts and what they mean for Aruba's economy" },
  'privacy-statement': { kicker: 'Privacy statement', headline: 'How we collect, use and protect personal data' },
};

export const getStaticPaths: GetStaticPaths = () => Object.keys(CARDS).map((slug) => ({ params: { slug } }));

export const GET: APIRoute = async ({ params }) => {
  const card = CARDS[params.slug as string];
  const png = await renderCard(card);
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
