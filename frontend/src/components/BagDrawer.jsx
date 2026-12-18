import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { groupOf, iconOf, imageOf, nameOf, pick } from '../utils/catalogue';

export default function BagDrawer({ open, onClose, items, count, onChange, onRemove }) {
  const navigate = useNavigate();
  if (!open) return null;

  const totalNet = items.reduce(
    (sum, item) => sum + (parseFloat(item.product?.net_weight) || 0) * item.quantity,
    0
  );
  const totalGross = items.reduce(
    (sum, item) => sum + (parseFloat(item.product?.gross_weight) || 0) * item.quantity,
    0
  );

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <aside className="drawer-panel glass-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div className="drawer-title">
            <ShoppingBag size={18} />
            <h3>Your Bag ({count})</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close bag">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {!items.length ? (
            <div className="empty-bag">
              <Sparkles size={32} />
              <p>Your jewellery bag is empty.</p>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  onClose();
                  navigate('/products');
                }}
              >
                EXPLORE COLLECTION
              </button>
            </div>
          ) : (
            items.map(({ id, product, quantity }) => {
              const src = imageOf(product) || iconOf(product);
              return (
                <div className="drawer-item" key={id}>
                  <div className="drawer-thumb">
                    {src ? <img src={src} alt={nameOf(product)} /> : <Sparkles size={20} />}
                  </div>
                  <div className="drawer-item-info">
                    <small>{groupOf(product) || 'Catalogue'} · {pick(product, ['design_no'], '—')}</small>
                    <b>{nameOf(product)}</b>
                    {product.net_weight && (
                      <span className="mono-sub">Net {product.net_weight} g</span>
                    )}
                    <div className="qty-bar">
                      <button type="button" onClick={() => onChange(id, -1)} aria-label="Decrease">
                        <Minus size={12} />
                      </button>
                      <span className="mono">{quantity}</span>
                      <button type="button" onClick={() => onChange(id, 1)} aria-label="Increase">
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                  <button type="button" className="icon-btn danger" onClick={() => onRemove(id)} aria-label="Remove item">
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="drawer-foot">
            <div className="drawer-totals">
              <div>
                <span>Total Gross Weight</span>
                <b className="mono">{totalGross.toFixed(3)} g</b>
              </div>
              <div>
                <span>Total Net Weight</span>
                <b className="mono gold-text">{totalNet.toFixed(3)} g</b>
              </div>
            </div>
            <div className="drawer-actions">
              <button
                type="button"
                className="btn-gold"
                onClick={() => {
                  onClose();
                  navigate('/checkout');
                }}
              >
                CONTINUE TO CHECKOUT
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  onClose();
                  navigate('/cart');
                }}
              >
                VIEW FULL BAG
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
