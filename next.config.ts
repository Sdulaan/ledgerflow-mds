import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['exceljs', 'jspdf', 'jspdf-autotable'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
