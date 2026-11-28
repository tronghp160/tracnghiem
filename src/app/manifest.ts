import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ÔnNhanh — Ôn trắc nghiệm chuẩn LMS',
    short_name: 'ÔnNhanh',
    description:
      'Ứng dụng ôn thi trắc nghiệm đại học chuẩn LMS từ file đề cương Word và PDF ngay trên điện thoại.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F8FAFC',
    theme_color: '#1E3A5F',
    lang: 'vi',
    categories: ['education', 'productivity'],
    icons: [
      {
        src: '/icon-192',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
