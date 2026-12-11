import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** The pairing link as a QR code. Always dark-on-white with a quiet zone: scanners need that contrast in any theme. */
export function PairingQr({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(value, { margin: 2, width: 220, errorCorrectionLevel: "M" })
      .then((u) => live && setSrc(u))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [value]);
  if (!src) return null;
  return (
    <img
      src={src}
      width={220}
      height={220}
      alt="QR code for pairing the Pocketloom companion app"
      data-testid="pairing-qr"
      data-pair-url={value}
      className="pairing-qr"
    />
  );
}
