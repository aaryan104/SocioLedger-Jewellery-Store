import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Download, ExternalLink, Rotate3d, Sparkles, X } from 'lucide-react';
import {
  cadOf,
  formatDate,
  formatWeight,
  groupOf,
  iconOf,
  idOf,
  imageOf,
  KNOWN_PRODUCT_KEYS,
  nameOf,
  pick,
  priceLabel,
} from '../utils/catalogue';

export default function QuickInspectModal({ product, siteSettings, onClose, onAdd }) {
  const [activeSrc, setActiveSrc] = useState('');
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [dragging, setDragging] = useState(false);

  const mainPhoto = pick(product, ['photo', 'image', 'image_url'], '');
  const iconPhoto = iconOf(product);

  useEffect(() => {
    if (product) {
      setActiveSrc(imageOf(product));
      setTilt({ rx: 0, ry: 0 });
    }
  }, [product]);

  useEffect(() => {
    if (!product) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const cadUrl = cadOf(product);
  const extraEntries = Object.entries(product).filter(
    ([k, v]) => !KNOWN_PRODUCT_KEYS.has(k) && v !== null && v !== undefined && v !== ''
  );

  const handleStageMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    if (dragging || e.pointerType === 'mouse') {
      setTilt({ rx: -py * 24, ry: px * 28 });
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={nameOf(product)} onClick={onClose}>
      <div className="modal-panel glass-panel" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>

        <div className="modal-grid">
          <div className="modal-stage-col">
            <div
              className="inspect-3d-stage"
              onPointerDown={() => setDragging(true)}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => {
                setDragging(false);
                setTilt({ rx: 0, ry: 0 });
              }}
              onPointerMove={handleStageMove}
            >
              <div
                className="inspect-3d-frame"
                style={{
                  transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                }}
              >
                {activeSrc ? (
                  <img src={activeSrc} alt={nameOf(product)} />
                ) : (
                  <Sparkles size={48} />
                )}
              </div>
              <div className="stage-pill">
                <Rotate3d size={14} />
                <span>3D Tilt View • Move Cursor or Drag</span>
              </div>
            </div>

            {(mainPhoto || iconPhoto) && (
              <div className="thumb-strip">
                {mainPhoto && (
                  <button
                    type="button"
                    className={activeSrc === mainPhoto ? 'thumb selected' : 'thumb'}
                    onClick={() => setActiveSrc(mainPhoto)}
                  >
                    <img src={mainPhoto} alt="Full" />
                    <span>Photo</span>
                  </button>
                )}
                {iconPhoto && (
                  <button
                    type="button"
                    className={activeSrc === iconPhoto ? 'thumb selected' : 'thumb'}
                    onClick={() => setActiveSrc(iconPhoto)}
                  >
                    <img src={iconPhoto} alt="Icon" />
                    <span>Icon</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="modal-info-col">
            <div className="badge-row">
              <span className="pill-gold">{groupOf(product) || 'Catalogue Item'}</span>
              {cadUrl && (
                <span className="pill-cad">
                  <Box size={12} /> 3D CAD (.3dm)
                </span>
              )}
            </div>

            <p className="mono-id">DESIGN {pick(product, ['design_no'], '—')}</p>
            <h2>{nameOf(product)}</h2>
            <p className="modal-price">{priceLabel(product, siteSettings)}</p>

            <div className="weight-grid">
              <div className="weight-cell">
                <span>Gross Weight</span>
                <b>{formatWeight(product.gross_weight)}</b>
              </div>
              <div className="weight-cell">
                <span>Less Weight</span>
                <b>{formatWeight(product.less_weight)}</b>
              </div>
              <div className="weight-cell">
                <span>Carat Weight</span>
                <b className="gold-text">{formatWeight(product.carat_weight, 'ct')}</b>
              </div>
              <div className="weight-cell">
                <span>Net Weight</span>
                <b>{formatWeight(product.net_weight)}</b>
              </div>
            </div>

            <dl className="spec-list">
              <div>
                <dt>ID</dt>
                <dd className="mono">{idOf(product)}</dd>
              </div>
              <div>
                <dt>Created At</dt>
                <dd className="mono">{formatDate(product.created_at)}</dd>
              </div>
              {extraEntries.map(([k, v]) => (
                <div key={k}>
                  <dt>{k.replace(/_/g, ' ')}</dt>
                  <dd>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
                </div>
              ))}
            </dl>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-gold"
                onClick={() => {
                  onAdd(product);
                  onClose();
                }}
              >
                ADD TO BAG
              </button>
              <Link className="btn-outline" to={`/product/${encodeURIComponent(idOf(product))}`} onClick={onClose}>
                FULL DETAILS <ExternalLink size={14} />
              </Link>
              {cadUrl && (
                <a className="btn-outline" href={cadUrl} target="_blank" rel="noreferrer">
                  <Download size={14} /> .3DM CAD
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
