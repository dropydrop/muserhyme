import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/**": [
      "./data/muserhyme-dictionary.json",
      "./data/muserhyme-dictionary.meta.json",
      "./data/muserhyme-demo-words.json",
    ],
  },
  outputFileTracingExcludes: {
    "/**": ["./data/lexique.tsv"],
  },
};

export default nextConfig;
