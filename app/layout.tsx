import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { VercelToolbar } from "@vercel/toolbar/next";
import AppProviders from "./components/AppProviders";
import { SITE_URL, getSiteUrl } from "./context/site";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-plus-jakarta",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Carlos Felipe Carreira | Menos abstração, mais tração.",
    template: "%s | Carlos Felipe Carreira",
  },
  description:
    "Menos slides. Mais vendas. Orquestração de IA, Lean Ops e inteligência de dados para escala comercial.",
  keywords: [
    "Carlos Felipe Carreira",
    "Lean Ops",
    "MarTech",
    "AI Engineer",
    "RevOps",
    "Business Intelligence",
    "Turnaround Comercial",
    "Google Gemini",
    "Next.js",
    "Marketing Operations",
    "MarOps",
    "CRM",
    "Automação de Marketing",
    "Account-Based Marketing (ABM)",
  ],
  authors: [{ name: "Carlos Felipe Carreira", url: SITE_URL }],
  creator: "Carlos Felipe Carreira",
  alternates: {
    canonical: getSiteUrl("/"),
  },
  openGraph: {
    title: "Carlos Felipe Carreira | AI Profiler & Lean Ops Portfolio",
    description:
      "Orquestração de IA e dados para escala comercial. Portfólio interativo com terminal de IA integrado.",
    url: getSiteUrl("/"),
    siteName: "C.F. Carreira // MarOps, RevOps & IA Aplicada",
    locale: "pt_BR",
    type: "website",
    images: [
      {
        url: "/images/og-home.jpg?v=2",
        width: 1200,
        height: 630,
        alt: "Carlos Felipe Carreira - AI Profiler",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Carlos Felipe Carreira | AI Profiler & Lean Ops Portfolio",
    description: "Orquestração de IA e dados para escala comercial.",
    images: ["/images/og-home.jpg?v=2"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const shouldInjectToolbar = process.env.NODE_ENV === "development";

  return (
    <html lang="pt-BR" className={`${inter.variable} ${jakarta.variable}`}>
      <head>
        <link
          rel="preload"
          as="image"
          type="image/webp"
          href="/footages/ai-profiler-1080p-202608271650-poster.webp"
          fetchPriority="high"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Person",
              name: "Carlos Felipe Carreira",
              url: SITE_URL,
              jobTitle:
                "Head & Gerente Sênior de Marketing Operations (MarOps), RevOps & MarTech | IA Aplicada",
              alumniOf: {
                "@type": "EducationalOrganization",
                name: "PUCRS - Pontifícia Universidade Católica do Rio Grande do Sul",
              },
              knowsAbout: [
                "Artificial Intelligence",
                "Lean Operations",
                "Business Intelligence",
                "MarTech & RevOps",
                "High-Ticket Sales",
                "Google Gemini",
                "Next.js",
                "Marketing Operations",
                "MarOps",
                "CRM",
                "Automação de Marketing",
                "Account-Based Marketing (ABM)",
              ],
              sameAs: ["https://www.linkedin.com/in/cfcarreira"],
            }),
          }}
        />
      </head>
      <body className="font-sans antialiased selection:bg-cosmos-cyan selection:text-cosmos-base">
        <AppProviders>{children}</AppProviders>
        {shouldInjectToolbar && <VercelToolbar />}
      </body>
    </html>
  );
}
