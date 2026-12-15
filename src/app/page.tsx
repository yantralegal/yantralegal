import React from 'react';
import { getSiteSettings } from '@/lib/dataFetcher';
import WhatsAppCTA from '../components/WhatsAppCTA';
import ScrollObserver from '../components/ScrollObserver';
import HeroSection2 from '../components/HeroSection2';
import IntroductionSection from '../components/IntroductionSection';
import AboutPrincipal from '../components/AboutPrincipal';
import SupportingDiverseCommunities from '../components/SupportingDiverseCommunities';
import ServicesSection from '../components/ServicesSection';
import BlogSection from '../components/BlogSection';
import TestimonialsSection from '../components/TestimonialsSection';
import FAQSection from '../components/FAQSection';
import AffiliationsSection from '../components/AffiliationsSection';
import ContactSection from '../components/ContactSection';
import Footer from '../components/Footer';

export default async function Home() {
  const settings = await getSiteSettings();

  return (
    <main>
      <ScrollObserver />
      <HeroSection2 />
      <AffiliationsSection />
      <ServicesSection />
      {/* <IntroductionSection /> */}
      {/* <AboutPrincipal /> */}
      <SupportingDiverseCommunities />

      <TestimonialsSection />
      <BlogSection />
      <FAQSection />
      <ContactSection />
      <Footer />
      <WhatsAppCTA phone={settings.whatsapp} />
    </main>
  );
}
