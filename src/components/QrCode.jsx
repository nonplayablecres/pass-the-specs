import { useMemo } from 'react';
import { qrPath } from '../lib/qr.js';

// A QR code drawn as crisp squares (white card, dark squares: what phone cameras read best)
export default function QrCode({ text, size = 160, label }) {
  const q = useMemo(() => { try { return qrPath(text); } catch { return null; } }, [text]);
  if (!q) return null;
  return (
    <svg className="qr" width={size} height={size} viewBox={`0 0 ${q.view} ${q.view}`} role="img" aria-label={label || 'QR code'} shapeRendering="crispEdges">
      <rect width={q.view} height={q.view} fill="#fff" />
      <path d={q.d} fill="#0a0a0b" />
    </svg>
  );
}
