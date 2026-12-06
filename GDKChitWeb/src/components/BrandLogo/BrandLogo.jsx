import React, { useId } from 'react';
import './BrandLogo.css';

const DK_LOGO_PATH =
  'M 139.08 36.06 L 117.16 48.79 L 117.16 90.75 L 112.44 94.05 L 92.87 105.37 L 92.17 105.37 L 91.22 106.31 L 60.81 123.52 L 57.04 126.11 L 53.27 130.12 L 51.38 132.95 L 48.55 139.79 L 47.84 148.28 L 49.26 155.58 L 52.32 161.48 L 54.92 164.54 L 59.16 168.31 L 101.60 192.83 L 107.25 194.72 L 114.33 195.19 L 120.22 194.25 L 126.35 191.65 L 129.65 189.30 L 134.84 183.87 L 138.61 175.86 L 139.32 171.61 L 139.32 155.11 L 140.26 154.40 L 196.84 194.72 L 196.84 165.25 L 157.47 138.61 L 158.41 137.43 L 196.84 109.85 L 197.08 82.03 L 196.84 81.56 L 195.66 82.03 L 140.02 122.58 L 139.32 121.63 Z M 116.45 117.16 L 117.16 117.86 L 117.16 164.54 L 115.98 167.37 L 114.09 169.26 L 111.73 170.44 L 107.49 170.44 L 75.90 152.52 L 74.01 150.87 L 72.60 148.75 L 72.36 144.97 L 73.30 142.85 L 75.43 140.73 Z';

const BrandLogo = ({ className = '', alt = 'GDK Chit Funds', size, ...rest }) => {
  const gradId = useId().replace(/:/g, '');

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      fill="none"
      role="img"
      aria-label={alt}
      className={`gdk-brand-logo ${className}`.trim()}
      style={size ? { width: size, height: size } : undefined}
      {...rest}
    >
      <defs>
        <linearGradient id={`gdkGrad-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" className="gdk-brand-stop-start" />
          <stop offset="100%" className="gdk-brand-stop-end" />
        </linearGradient>
      </defs>
      <circle
        cx="128"
        cy="128"
        r="120"
        fill={`url(#gdkGrad-${gradId})`}
        className="gdk-brand-circle"
        strokeWidth="5"
      />
      <path
        d={DK_LOGO_PATH}
        fillRule="evenodd"
        className="gdk-brand-monogram"
      />
    </svg>
  );
};

export default BrandLogo;
