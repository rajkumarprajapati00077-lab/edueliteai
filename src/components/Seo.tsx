import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Per-route SEO head management (no extra dependency).
 * Static fallback meta for crawlers lives in index.html; this component
 * keeps title / description / canonical / Open Graph / Twitter cards
 * correct as the SPA navigates. Canonical domain: edueliteai.site.je
 * (the only public site).
 */

export const SITE_URL = "https://edueliteai.site.je";
const OG_IMAGE = `${SITE_URL}/og-image.png`;

type RouteSeo = { title: string; description: string; index?: boolean };

const DEFAULT: RouteSeo = {
  title: "EduEliteAI — AI Study Workspace for CA, CS & CMA Students",
  description:
    "AI study workspace for CA, CS and CMA aspirants: AI tutor, ICAI RTP/MTP/PYQ papers library (free to browse, downloads with Pro), AI copy checker, notes hub and quizzes. Core tools free with an account.",
};

const ROUTES: Record<string, RouteSeo> = {
  "/": DEFAULT,
  "/notes-hub": {
    title: "Notes Hub — CA, CS & CMA Study Material | EduEliteAI",
    description:
      "Browse CA, CS and CMA study resources in one place: notes, PDFs and ebooks for Foundation, Inter and Final. Listing free to browse; Pro downloads with a subscription.",
  },
  "/community": {
    title: "Student Community — CA, CS & CMA | EduEliteAI",
    description:
      "Join CA, CS and CMA student communities to clear doubts faster and learn together with fellow aspirants.",
  },
  "/teachers": {
    title: "Teachers & Free One-Shot Lectures for CA Students | EduEliteAI",
    description:
      "Find CA faculty references and official free one-shot lectures, with student reviews, for Foundation, Inter and Final subjects.",
  },
  "/test-papers": {
    title: "CA Test Papers — Chapter & Subject Tests | EduEliteAI",
    description:
      "Practise with CA test papers by subject and chapter, and track your preparation before the ICAI exam attempt.",
  },
  "/papers": {
    title: "ICAI RTP, MTP & PYQ Papers Library | EduEliteAI",
    description:
      "ICAI Revision Test Papers (RTP), Mock Test Papers (MTP) and previous year question papers (PYQ) for CA Foundation, Inter and Final, filtered by course, subject and attempt. Listing free to browse; downloads with Pro. Official papers are also free from ICAI.",
  },
  "/pro": {
    title: "EduEliteAI Pro — Full Platform Access for CA, CS & CMA Students",
    description:
      "Unlock EduEliteAI Pro: organised papers-library downloads, AI tools and premium study features for CA, CS and CMA aspirants. Official institute material remains free from the institute.",
  },
  "/privacy": {
    title: "Privacy Policy & Disclaimer | EduEliteAI",
    description:
      "EduEliteAI privacy policy and disclaimer: what data we collect, how AI tools process your content, subscription terms and copyright takedown contact.",
  },
  "/info/about": {
    title: "About EduEliteAI — Built for CA, CS & CMA Students",
    description:
      "EduEliteAI by Team Apex AI Academy is a study material hub with AI tools built for Indian CA, CS and CMA students.",
  },
  "/info/terms": {
    title: "Terms of Use | EduEliteAI",
    description:
      "Terms of use for EduEliteAI: accounts, subscriptions, faculty reviews, batch links and content ownership.",
  },
  "/info/contact": {
    title: "Contact EduEliteAI",
    description:
      "Contact the EduEliteAI team for support, feedback and copyright or takedown requests.",
  },
  "/auth": {
    title: "Sign In | EduEliteAI",
    description: "Sign in to your EduEliteAI study workspace for CA, CS and CMA preparation.",
    index: false,
  },
  "/reset-password": {
    title: "Reset Password | EduEliteAI",
    description: "Reset your EduEliteAI account password.",
    index: false,
  },
};

function setMeta(selector: string, attr: "name" | "property", key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", value);
}

export const Seo = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const route = ROUTES[pathname];
    // Login-walled app routes and unknown paths: keep them out of the index.
    const seo: RouteSeo = route ?? { ...DEFAULT, index: false };
    const canonical = `${SITE_URL}${pathname === "/" ? "/" : pathname}`;

    document.title = seo.title;
    setMeta('meta[name="description"]', "name", "description", seo.description);
    setMeta(
      'meta[name="robots"]',
      "name",
      "robots",
      seo.index === false ? "noindex, nofollow" : "index, follow, max-image-preview:large",
    );
    setMeta('meta[property="og:title"]', "property", "og:title", seo.title);
    setMeta('meta[property="og:description"]', "property", "og:description", seo.description);
    setMeta('meta[property="og:url"]', "property", "og:url", canonical);
    setMeta('meta[property="og:image"]', "property", "og:image", OG_IMAGE);
    setMeta('meta[name="twitter:title"]', "name", "twitter:title", seo.title);
    setMeta('meta[name="twitter:description"]', "name", "twitter:description", seo.description);
    setMeta('meta[name="twitter:image"]', "name", "twitter:image", OG_IMAGE);

    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.setAttribute("rel", "canonical");
      document.head.appendChild(link);
    }
    link.setAttribute("href", canonical);
  }, [pathname]);

  return null;
};
