
import React, { useEffect, useRef, Suspense } from 'react';
import { Route, Routes, BrowserRouter as Router, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Toaster } from '@/components/ui/sonner';
import ScrollToTop from '@/components/ScrollToTop.jsx';
import ChatWidgetGate from '@/components/ChatWidgetGate.jsx';

import { useGTM } from '@/hooks/useGTM.js';
import { usePixel } from '@/hooks/usePixel.js';

// Lazy loaded pages for code splitting
const CoreServicePage = React.lazy(() => import('@/pages/CoreServicePage.jsx'));
const NearMePage = React.lazy(() => import('@/pages/NearMePage.jsx'));
const OneTimeCleanupPage = React.lazy(() => import('@/pages/OneTimeCleanupPage.jsx'));
const ServicesPage = React.lazy(() => import('@/pages/ServicesPage.jsx'));
const PricingPage = React.lazy(() => import('@/pages/PricingPage.jsx'));
const AboutPage = React.lazy(() => import('@/pages/AboutPage.jsx'));
const FAQPage = React.lazy(() => import('@/pages/FAQPage.jsx'));
const ComparisonPage = React.lazy(() => import('@/pages/ComparisonPage.jsx'));
const QuoteRequestPage = React.lazy(() => import('@/pages/QuoteRequestPage.jsx'));
const ThankYouPage = React.lazy(() => import('@/pages/ThankYouPage.jsx'));
const BookPage = React.lazy(() => import('@/pages/BookPage.jsx'));
const SpringSpecialPage = React.lazy(() => import('@/pages/SpringSpecialPage.jsx'));
const FirstScoopFreePage = React.lazy(() => import('@/pages/FirstScoopFreePage.jsx'));
const PrivacyPolicyPage = React.lazy(() => import('@/pages/PrivacyPolicyPage.jsx'));
const TermsOfServicePage = React.lazy(() => import('@/pages/TermsOfServicePage.jsx'));
const PetSafeChecklistLandingPage = React.lazy(() => import('@/pages/PetSafeChecklistLandingPage.jsx'));
const DogParkGuideLandingPage = React.lazy(() => import('@/pages/DogParkGuideLandingPage.jsx'));
const DogPoopRemovalPage = React.lazy(() => import('@/pages/DogPoopRemovalPage.jsx'));
const PetWasteRemovalPage = React.lazy(() => import('@/pages/PetWasteRemovalPage.jsx'));
const DogPoopScoopingPage = React.lazy(() => import('@/pages/DogPoopScoopingPage.jsx'));
const YardCleanupPage = React.lazy(() => import('@/pages/YardCleanupPage.jsx'));
const ServiceAreasPage = React.lazy(() => import('@/pages/ServiceAreasPage.jsx'));

// Location Template for dynamic routing
const LocationTemplate = React.lazy(() => import('@/components/LocationTemplate.jsx'));

// Commercial / community pages
const HOAPetWasteRemovalPage = React.lazy(() => import('@/pages/HOAPetWasteRemovalPage.jsx'));
const ApartmentDogParkPage = React.lazy(() => import('@/pages/ApartmentDogParkPage.jsx'));
const PetWasteStationPage = React.lazy(() => import('@/pages/PetWasteStationPage.jsx'));

// Blogs
const BlogListPage = React.lazy(() => import('@/pages/BlogListPage.jsx'));

// Specific/Working Blog Pages (Live)
const HowOftenCleanYard = React.lazy(() => import('@/pages/blog/HowOftenCleanYardPage.jsx'));
const AshevilleHomeownersPage = React.lazy(() => import('@/pages/blog/AshevilleHomeownersPage.jsx'));
const CommercialPetWastePage = React.lazy(() => import('@/pages/blog/CommercialPetWastePage.jsx'));
const BlogSignalMountain = React.lazy(() => import('@/pages/blog/BlogSignalMountainPage.jsx'));
const BlogSoddyDaisy = React.lazy(() => import('@/pages/blog/BlogSoddyDaisyPage.jsx'));
const DogPoopCleanupSummerHeat = React.lazy(() => import('@/pages/blog/DogPoopCleanupSummerHeatAsheville.jsx'));
const DogParksAsheville = React.lazy(() => import('@/pages/blog/DogParksAshevillePage.jsx'));
const PooperScooperCostAsheville = React.lazy(() => import('@/pages/blog/PooperScooperCostAsheville.jsx'));
const BestPooperScooperServicesAsheville = React.lazy(() => import('@/pages/blog/BestPooperScooperServicesAsheville.jsx'));
const HowOftenScoopDogPoopAsheville = React.lazy(() => import('@/pages/blog/HowOftenScoopDogPoopAsheville.jsx'));
const IsDogPoopHurtingYourAshevilleYard = React.lazy(() => import('@/pages/blog/IsDogPoopHurtingYourAshevilleYard.jsx'));
const IsDogWasteBadForLawn = React.lazy(() => import('@/pages/blog/IsDogWasteBadForLawn.jsx'));
const SpringPetCareChecklist = React.lazy(() => import('@/pages/blog/SpringPetCareChecklist.jsx'));
const ProfessionalWasteRemovalBenefits = React.lazy(() => import('@/pages/blog/BlogArticle1_ProfessionalWasteRemovalBenefits.jsx'));
const SeasonalPetCareTips = React.lazy(() => import('@/pages/blog/BlogArticle2_SeasonalPetCareTips.jsx'));
const HealthBenefitsYardCleanup = React.lazy(() => import('@/pages/blog/BlogArticle3_HealthBenefitsYardCleanup.jsx'));
const CustomerSuccessStories = React.lazy(() => import('@/pages/blog/BlogArticle4_CustomerSuccessStories.jsx'));
const DIYVsProfessional = React.lazy(() => import('@/pages/blog/BlogArticle5_DIYVsProfessional.jsx'));
const LawnHealthAndPetWaste = React.lazy(() => import('@/pages/blog/BlogArticle6_LawnHealthAndPetWaste.jsx'));
const HealthRisksOfPetWaste = React.lazy(() => import('@/pages/blog/BlogArticle7_HealthRisksOfPetWaste.jsx'));
const PetWasteManagementGuide = React.lazy(() => import('@/pages/blog/BlogArticle8_PetWasteManagementGuide.jsx'));
const BenefitsPage = React.lazy(() => import('@/pages/blog/BenefitsPage.jsx'));
const GeoBlogPost = React.lazy(() => import('@/pages/blog/GeoBlogPost.jsx'));

// Media / Utilities
const RedditOAuthCallbackPage = React.lazy(() => import('@/pages/RedditOAuthCallbackPage.jsx'));
const QuickBooksOAuthCallbackPage = React.lazy(() => import('@/pages/QuickBooksOAuthCallbackPage.jsx'));

// Sitemap Route
const SitemapXML = React.lazy(() => import('@/pages/SitemapXML.jsx'));
import HowItWorksPage from '@/pages/HowItWorksPage.jsx';

const RouteTracker = () => {
  const location = useLocation();
  const { trackPageView } = usePixel();
  // index.html already fires PageView for the initial load. Without this guard
  // the first page of every session was counted twice.
  const firstLoad = useRef(true);

  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    trackPageView();
  }, [location, trackPageView]);

  return null;
};

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <div className="animate-pulse flex flex-col items-center">
      <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4"></div>
      <p className="text-muted-foreground font-medium">Loading...</p>
    </div>
  </div>
);

// Everything inside the router. Split out so tools/prerender.mjs can render it under
// a StaticRouter at build time and give crawlers the real page instead of an empty shell.
export function AppRoutes() {
  useGTM('GTM-P7C595MM');

  return (
    <>
      {/* Site-wide og tags and the LocalBusiness JSON-LD are written into every page's
          static <head> at build time (tools/inject-seo.cjs), so they are not repeated here. */}
      
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
      
      <ScrollToTop />
      <RouteTracker />
      
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/sitemap.xml" element={<SitemapXML />} />

          <Route path="/" element={<CoreServicePage />} />
          <Route path="/near-me" element={<NearMePage />} />
          <Route path="/one-time-cleanup" element={<OneTimeCleanupPage />} />

          <Route path="/services" element={<ServicesPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/faq" element={<FAQPage />} />
          <Route path="/comparison" element={<ComparisonPage />} />
          <Route path="/quote" element={<QuoteRequestPage />} />
          <Route path="/thank-you" element={<ThankYouPage />} />
          <Route path="/book" element={<BookPage />} />
          <Route path="/spring-special" element={<SpringSpecialPage />} />
          <Route path="/1st-scoop-free" element={<FirstScoopFreePage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms-of-service" element={<TermsOfServicePage />} />
          
          <Route path="/dog-poop-removal-asheville" element={<DogPoopRemovalPage />} />
          <Route path="/pet-waste-removal-asheville" element={<PetWasteRemovalPage />} />
          <Route path="/dog-poop-scooping-asheville" element={<DogPoopScoopingPage />} />
          <Route path="/hoa-pet-waste-removal-asheville" element={<HOAPetWasteRemovalPage />} />
          <Route path="/apartment-dog-park-cleaning-asheville" element={<ApartmentDogParkPage />} />
          <Route path="/pet-waste-station-installation-asheville" element={<PetWasteStationPage />} />
          <Route path="/yard-cleanup-asheville" element={<YardCleanupPage />} />

          <Route path="/pet-safe-checklist" element={<PetSafeChecklistLandingPage />} />
          <Route path="/dog-park-guide" element={<DogParkGuideLandingPage />} />

          <Route path="/reddit-oauth-callback" element={<RedditOAuthCallbackPage />} />
          <Route path="/qb-oauth-callback" element={<QuickBooksOAuthCallbackPage />} />
          
          <Route path="/service-areas" element={<ServiceAreasPage />} />
          <Route path="/service/:slug" element={<LocationTemplate />} />

          <Route path="/blog" element={<BlogListPage />} />
          <Route path="/blog/asheville-pet-waste-removal-homeowners" element={<AshevilleHomeownersPage />} />
          <Route path="/blog/commercial-pet-waste-removal-asheville" element={<CommercialPetWastePage />} />
          <Route path="/blog/how-often-clean-yard" element={<HowOftenCleanYard />} />
          <Route path="/blog/black-mountain" element={<BlogSignalMountain />} />
          <Route path="/blog/weaverville" element={<BlogSoddyDaisy />} />
          <Route path="/blog/dog-poop-cleanup-asheville-summer-heat" element={<DogPoopCleanupSummerHeat />} />
          <Route path="/blog/best-dog-parks-asheville-nc" element={<DogParksAsheville />} />
          
          <Route path="/blog/pooper-scooper-cost-asheville" element={<PooperScooperCostAsheville />} />
          <Route path="/blog/best-pooper-scooper-services-asheville" element={<BestPooperScooperServicesAsheville />} />
          <Route path="/blog/how-often-scoop-dog-poop-asheville" element={<HowOftenScoopDogPoopAsheville />} />
          <Route path="/blog/is-dog-poop-hurting-your-asheville-yard" element={<IsDogPoopHurtingYourAshevilleYard />} />
          <Route path="/blog/is-dog-waste-bad-for-lawn" element={<IsDogWasteBadForLawn />} />
          <Route path="/blog/spring-pet-care-checklist" element={<SpringPetCareChecklist />} />
          <Route path="/blog/professional-waste-removal-benefits" element={<ProfessionalWasteRemovalBenefits />} />
          <Route path="/blog/seasonal-pet-care-tips" element={<SeasonalPetCareTips />} />
          <Route path="/blog/health-benefits-yard-cleanup" element={<HealthBenefitsYardCleanup />} />
          <Route path="/blog/customer-success-stories" element={<CustomerSuccessStories />} />
          <Route path="/blog/diy-vs-professional" element={<DIYVsProfessional />} />
          <Route path="/blog/lawn-health-and-pet-waste" element={<LawnHealthAndPetWaste />} />
          <Route path="/blog/health-risks-of-pet-waste" element={<HealthRisksOfPetWaste />} />
          <Route path="/blog/pet-waste-management-guide" element={<PetWasteManagementGuide />} />
          <Route path="/blog/benefits" element={<BenefitsPage />} />
          {/* Posts from data/geoPosts.js. Paths are written out so verify-routes.cjs can see them. */}
          <Route path="/blog/what-does-a-pooper-scooper-service-do-asheville" element={<GeoBlogPost slug="what-does-a-pooper-scooper-service-do-asheville" />} />
          <Route path="/blog/fall-winter-dog-poop-cleanup-asheville" element={<GeoBlogPost slug="fall-winter-dog-poop-cleanup-asheville" />} />
          <Route path="/blog/vacation-rental-pet-waste-cleanup-asheville" element={<GeoBlogPost slug="vacation-rental-pet-waste-cleanup-asheville" />} />

          <Route path="*" element={
            <>
              <Helmet><meta name="robots" content="noindex, nofollow" /></Helmet>
              <div className="min-h-screen flex items-center justify-center bg-background">
              <div className="text-center">
                <h1 className="mb-4 text-4xl font-bold">404 - Page Not Found</h1>
                <p className="text-muted-foreground mb-6">The page you're looking for doesn't exist.</p>
                <a href="/" className="text-primary hover:underline font-bold">Back to home</a>
              </div>
            </div>
          </>
          } />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
          </Routes>
      </Suspense>
      
      <ChatWidgetGate />
      <Toaster />
    </>
  );
}

function App() {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
}

export default App;
