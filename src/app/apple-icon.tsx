import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(145deg, #1E3A5F 0%, #0F6CBF 100%)',
          color: '#FFFFFF',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 122,
            height: 122,
            borderRadius: 30,
            background: 'rgba(255, 255, 255, 0.14)',
            border: '3px solid rgba(255, 255, 255, 0.32)',
            flexDirection: 'column',
          }}
        >
          <span style={{ fontSize: 52, fontWeight: 800, letterSpacing: -2, lineHeight: 1 }}>ON</span>
          <span
            style={{
              marginTop: 6,
              fontSize: 16,
              fontWeight: 700,
              color: '#FDE047',
              letterSpacing: 1.5,
            }}
          >
            NHANH
          </span>
        </div>
      </div>
    ),
    { ...size },
  );
}
