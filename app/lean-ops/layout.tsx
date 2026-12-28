import type { Metadata } from "next";
import { getSiteUrl } from "../context/site";

export const metadata: Metadata = {
  title: "Lean Ops: Cockpit Comercial com IA a Custo Zero",
  description:
    "Como substituí a assinatura de um CRM por um motor próprio que capta, qualifica, faz o prontuário de cada lead, conversa com a voz da marca e prevê receita a custo zero.",
  alternates: {
    canonical: getSiteUrl("/lean-ops"),
  },
  openGraph: {
    title: "Lean Ops: Cockpit Comercial com IA a Custo Zero | Carlos Felipe Carreira",
    description:
      "Do SaaS caro a um motor comercial próprio com IA para captação e forecast a custo mensal R$ 0.",
    url: getSiteUrl("/lean-ops"),
    siteName: "C.F. Carreira // MarOps, RevOps & IA Aplicada",
    locale: "pt_BR",
    type: "article",
    images: [
      {
        url: "/images/og-lean-ops.jpg?v=2",
        width: 1200,
        height: 630,
        alt: "Lean Ops Case Study - Cockpit Comercial com IA",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Lean Ops: Cockpit Comercial com IA a Custo Zero | Carlos Felipe Carreira",
    description:
      "Do SaaS caro a um motor comercial próprio com IA para captação e forecast a custo mensal R$ 0.",
    images: ["/images/og-lean-ops.jpg?v=2"],
  },
};

export default function LeanOpsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
