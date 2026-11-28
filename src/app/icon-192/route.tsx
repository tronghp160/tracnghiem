import { ImageResponse } from 'next/og';

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 42,
          background: 'linear-gradient(145deg, #1E3A5F 0%, #0F6CBF 100%)',
          color: '#FFFFFF',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 68, fontWeight: 800, letterSpacing: -2, lineHeight: 1 }}>ON</span>
          <span style={{ marginTop: 6, fontSize: 20, fontWeight: 700, color: '#FDE047', letterSpacing: 1.5 }}>
            NHANH
          </span>
        </div>
      </div>
    ),
    { width: 192, height: 192 },
  );
}
