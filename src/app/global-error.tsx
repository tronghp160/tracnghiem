'use client';

// Last-resort boundary: replaces the root layout, so it must render its own <html>.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="vi">
      <body style={{ fontFamily: 'system-ui, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100vh', margin: 0, textAlign: 'center', padding: 16 }}>
        <div role="alert">
          <h1 style={{ fontSize: 24 }}>Có lỗi nghiêm trọng xảy ra</h1>
          <p style={{ color: '#475569' }}>Hãy tải lại trang. Nếu lỗi vẫn tiếp diễn, vui lòng quay lại sau.</p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 12, height: 44, padding: '0 20px', borderRadius: 8, border: 0, background: '#2563eb', color: '#fff', fontSize: 16 }}
          >
            Tải lại
          </button>
        </div>
      </body>
    </html>
  );
}
