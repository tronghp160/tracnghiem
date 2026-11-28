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
          background: 'linear-gradient(145deg, #1E3A5F 0%, #0F6CBF 100%)',
          color: '#FFFFFF',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: 360,
            height: 360,
            borderRadius: 84,
            background: 'rgba(255, 255, 255, 0.12)',
            border: '6px solid rgba(255, 255, 255, 0.3)',
          }}
        >
          <span style={{ fontSize: 164, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>ON</span>
          <span style={{ marginTop: 14, fontSize: 48, fontWeight: 700, color: '#FDE047', letterSpacing: 3 }}>
            NHANH
          </span>
        </div>
      </div>
    ),
    { width: 512, height: 512 },
  );
}
