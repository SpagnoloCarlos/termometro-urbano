import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Big_Shoulders, Public_Sans } from "next/font/google";
import { AUTHOR, SITE_DESCRIPTION, SITE_NAME, SITE_SHORT_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  subsets: ["latin"],
  axes: ["opsz"],
});

const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_SHORT_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [AUTHOR],
  creator: AUTHOR.name,
  keywords: [
    "Tucumán",
    "San Miguel de Tucumán",
    "islas de calor",
    "temperatura por barrio",
    "mapa térmico",
    "Landsat",
    "arbolado urbano",
    "Yerba Buena",
    "cambio climático",
    "ola de calor",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "es_AR",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: { index: true, follow: true },
  category: "science",
  // Search Console revisa cada tanto que siga publicado: si se quita, se pierde el acceso
  verification: { google: "Hkg0EydtlqgL6wAbFBdbCyLUomCnmBmpJ-yvdGr4iss" },
};

export const viewport: Viewport = {
  themeColor: "#140b33",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${bigShoulders.variable} ${publicSans.variable} h-full antialiased`}>
      <body className="h-full">
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
