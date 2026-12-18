import React, { useRef, useState } from 'react';

export default function Tilt3DCard({ children, className = '', maxTilt = 7 }) {
  const cardRef = useRef(null);
  const [style, setStyle] = useState({});

  const handlePointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * maxTilt * 2;
    const ry = (px - 0.5) * maxTilt * 2;

    setStyle({
      transform: `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px) scale3d(1.01, 1.01, 1.01)`,
      '--glare-x': `${(px * 100).toFixed(1)}%`,
      '--glare-y': `${(py * 100).toFixed(1)}%`,
      '--glare-opacity': '1',
    });
  };

  const handlePointerLeave = () => {
    setStyle({
      transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px) scale3d(1, 1, 1)',
      '--glare-opacity': '0',
    });
  };

  return (
    <div
      ref={cardRef}
      className={`tilt-card ${className}`}
      style={style}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="tilt-glare" aria-hidden="true" />
      {children}
    </div>
  );
}
