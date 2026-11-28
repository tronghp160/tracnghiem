import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro, Noto_Sans } from 'next/font/google';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import './globals.css';
import '@/styles/lms.css';

const beVietnamPro = Be_Vietnam_Pro({
  variable: '--font-be-vietnam-pro',
  subsets: ['vietnamese', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});

const notoSans = Noto_Sans({
  variable: '--font-lms',
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'ÔnNhanh — Ôn trắc nghiệm từ file đề cương',
    template: '%s · ÔnNhanh',
  },
  description:
    'Tải file đề cương .docx có đáp án tô màu, ÔnNhanh tự tách chương, tách câu, nhận diện đáp án để bạn luyện tập và thi thử ngay trên điện thoại.',
  openGraph: {
    title: 'ÔnNhanh — Ôn trắc nghiệm từ file đề cương',
    description:
      'Biến file đề cương Word có đáp án tô màu thành bộ đề luyện tập, thi thử, ôn câu sai.',
    type: 'website',
    locale: 'vi_VN',
    siteName: 'ÔnNhanh',
  },
  applicationName: 'ÔnNhanh',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ÔnNhanh',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1E3A5F',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} ${notoSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-slate-50 font-sans text-slate-900">
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
