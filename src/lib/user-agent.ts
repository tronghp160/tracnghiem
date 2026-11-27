export interface ParsedUserAgent {
  browser: string;
  os: string;
  deviceType: 'mobile' | 'desktop';
  label: string;
}

/** Lightweight, zero-dependency User-Agent parser for Admin session/device monitoring. */
export function parseUserAgent(ua: string | null | undefined): ParsedUserAgent {
  if (!ua || !ua.trim()) {
    return { browser: 'Không rõ', os: 'Không rõ', deviceType: 'desktop', label: 'Thiết bị không xác định' };
  }
  const s = ua.trim();

  let browser = 'Trình duyệt khác';
  if (/Zalo/i.test(s)) browser = 'Zalo WebView';
  else if (/FBAN|FBAV/i.test(s)) browser = 'Facebook WebView';
  else if (/coc_coc_browser/i.test(s)) browser = 'Cốc Cốc';
  else if (/Edg\//i.test(s) || /EdgA\//i.test(s) || /EdgiOS\//i.test(s)) browser = 'Edge';
  else if (/OPR\//i.test(s) || /Opera/i.test(s)) browser = 'Opera';
  else if (/Chrome\//i.test(s) || /CriOS\//i.test(s)) browser = 'Chrome';
  else if (/Firefox\//i.test(s) || /FxiOS\//i.test(s)) browser = 'Firefox';
  else if (/Safari\//i.test(s)) browser = 'Safari';

  let os = 'Không rõ';
  if (/iPhone|iPad|iPod/i.test(s)) os = 'iOS';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/Windows NT 10\.0/i.test(s)) os = 'Windows 10/11';
  else if (/Windows/i.test(s)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  const deviceType: 'mobile' | 'desktop' = /Mobile|Android|iPhone|iPad|iPod/i.test(s) ? 'mobile' : 'desktop';
  return {
    browser,
    os,
    deviceType,
    label: `${browser} · ${os}`,
  };
}
