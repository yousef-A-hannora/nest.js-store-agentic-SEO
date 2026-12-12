export interface ProductImage {
  url: string;
  alt: string;
  title?: string;
}

export interface ProductFaq {
  question: string;
  answer: string;
}

export interface ResolvedProductSeo {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  keywords: string[];
  openGraph: {
    title: string;
    description: string;
    image: string | null;
    url: string;
    type: string;
  };
  twitter: {
    card: string;
    title: string;
    description: string;
    image: string | null;
  };
}

export interface SitemapEntry {
  loc: string;
  lastmod: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: number;
}
