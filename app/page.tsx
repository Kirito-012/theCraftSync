import React from 'react';
import type { Metadata } from 'next';
import HeroSection from "./Components/herosection";
import ServicesSection from "./Components/Services";
import FAQSection from "./Components/Faq";
import TestimonialsSection from "./Components/newtestimonial";
import ProjectSection from "./Components/newourworks";
import ToolsSection from "./Components/ToolsSection";
import Blogs from "./Components/Blogs";
import Clients from "./Components/Clients";
import SmoothScroll from "./Components/SmoothScroll";

export const metadata: Metadata = {
  alternates: { canonical: 'https://www.thecraftsync.com' },
};

export default function Home() {
  return (
    <div className="will-change-transform">
      <SmoothScroll>
        <HeroSection />
        <ServicesSection />
        <ProjectSection />
        <ToolsSection />
        <TestimonialsSection />
        <Clients />
        <FAQSection />
        <Blogs />
      </SmoothScroll>
    </div>
  );
}
