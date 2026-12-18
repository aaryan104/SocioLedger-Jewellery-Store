import React, { useEffect, useState } from 'react';
import { Lock, LogOut, RotateCcw, Save, Settings, ShoppingBag } from 'lucide-react';
import {
  adminLogin,
  getAdminOrders,
  resetAdminSettings,
  updateAdminOrder,
  updateAdminSettings,
} from '../api';
import { formatDate, formatINR } from '../utils/catalogue';

const TEXT_FIELDS = [
  ['announcement_text', 'Top Announcement Bar Text'],
  ['brand_subtitle', 'Brand Subtitle (Navbar)'],
  ['hero_badge', 'Hero Live Badge Text'],
  ['hero_title_italic', 'Hero Italic Headline'],
  ['hero_subtitle', 'Hero Subtitle Paragraph'],
  ['hero_primary_cta', 'Hero Primary Button Text'],
  ['hero_secondary_cta', 'Hero Secondary Button Text'],
  ['collection_eyebrow', 'Home Collection Eyebrow'],
  ['collection_heading', 'Home Collection Heading'],
  ['collection_heading_italic', 'Home Collection Italic Word'],
  ['products_eyebrow', 'Catalogue Page Eyebrow'],
  ['products_heading', 'Catalogue Page Heading'],
  ['products_heading_italic', 'Catalogue Page Italic Phrase'],
  ['products_subtitle', 'Catalogue Page Subtitle'],
  ['footer_note', 'Footer Attribution Note'],
];

const PRICING_FIELDS = [
  ['gold_rate_per_gram', 'Gold Rate / Gram (INR, 0 = Price on Request)'],
  ['making_charge_percent', 'Making Charge (%)'],
  ['gst_percent', 'GST (%)'],
  ['booking_token_amount', 'Booking Advance Token (INR when item price is 0)'],
];

export default function AdminPage({ siteSettings, onSettingsChange }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('sl-admin-token') || '');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState('cms');
  const [draft, setDraft] = useState(siteSettings || {});
  const [orders, setOrders] = useState([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setDraft(siteSettings || {});
  }, [siteSettings]);

  const loadOrders = async (activeToken) => {
    if (!activeToken) return;
    try {
      const data = await getAdminOrders(activeToken);
      setOrders(data);
    } catch (err) {
      if (err.response?.status === 401) {
        sessionStorage.removeItem('sl-admin-token');
        setToken('');
      }
    }
  };

  useEffect(() => {
    if (token && tab === 'orders') {
      loadOrders(token);
    }
  }, [token, tab]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const t = await adminLogin(passcode);
      sessionStorage.setItem('sl-admin-token', t);
      setToken(t);
      setPasscode('');
    } catch {
      setAuthError('Invalid admin passcode. Default in .env.example is admin123.');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      const updated = await updateAdminSettings(token, draft);
      onSettingsChange(updated);
      setNotice('Storefront headings, texts, and checkout pricing saved.');
    } catch (err) {
      if (err.response?.status === 401) {
        sessionStorage.removeItem('sl-admin-token');
        setToken('');
      } else {
        setNotice('Could not save settings.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setNotice('');
    try {
      const reset = await resetAdminSettings(token);
      setDraft(reset);
      onSettingsChange(reset);
      setNotice('All storefront texts reset to defaults.');
    } finally {
      setSaving(false);
    }
  };

  const handleOrderPatch = async (orderId, patch) => {
    try {
      const updated = await updateAdminOrder(token, orderId, patch);
      setOrders((old) => old.map((o) => (o.id === orderId ? updated : o)));
    } catch {
      setNotice('Failed to update order status.');
    }
  };

  if (!token) {
    return (
      <main className="page-shell inner-page">
        <div className="admin-login glass-panel">
          <div className="success-icon">
            <Lock size={24} />
          </div>
          <p className="eyebrow">STORE ADMIN PORTAL</p>
          <h1>Admin <i>Sign In</i></h1>
          <p className="muted-copy">
            Edit any storefront heading, announcement, CTA label, gold rate, or manage customer orders &amp; payments.
          </p>
          <form onSubmit={handleLogin} className="checkout-form plain">
            <label>
              Admin Passcode
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter admin passcode (default: admin123)"
              />
            </label>
            {authError && <p className="error-text">{authError}</p>}
            <button type="submit" className="btn-gold lg">UNLOCK ADMIN PANEL</button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell inner-page">
      <div className="inner-head">
        <div>
          <p className="eyebrow">ADMIN CONTENT &amp; COMMERCE MANAGER</p>
          <h1>Storefront <i>Admin.</i></h1>
          <p className="muted-copy">
            Customize all headings and storefront text live, configure checkout valuation, and manage paid orders.
          </p>
        </div>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            sessionStorage.removeItem('sl-admin-token');
            setToken('');
          }}
        >
          <LogOut size={14} /> SIGN OUT
        </button>
      </div>

      <div className="chip-scroller">
        <button
          type="button"
          className={`filter-pill ${tab === 'cms' ? 'active' : ''}`}
          onClick={() => setTab('cms')}
        >
          <Settings size={14} /> Edit Headings &amp; Texts
        </button>
        <button
          type="button"
          className={`filter-pill ${tab === 'orders' ? 'active' : ''}`}
          onClick={() => setTab('orders')}
        >
          <ShoppingBag size={14} /> Orders &amp; Payments
        </button>
      </div>

      {notice && <div className="admin-toast glass-panel">{notice}</div>}

      {tab === 'cms' ? (
        <form className="admin-cms-grid" onSubmit={handleSave}>
          <section className="glass-panel admin-card">
            <h3>Storefront Headings &amp; Copy</h3>
            <div className="admin-fields">
              {TEXT_FIELDS.map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  {key === 'hero_subtitle' || key === 'products_subtitle' ? (
                    <textarea
                      value={draft[key] ?? ''}
                      onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      value={draft[key] ?? ''}
                      onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                    />
                  )}
                </label>
              ))}
            </div>
          </section>

          <section className="glass-panel admin-card">
            <h3>Checkout Valuation &amp; Payment Settings</h3>
            <p className="muted-copy">
              Catalogue data always stays 100% synced from SocioLedger APIs. Set Gold Rate &gt; 0 to auto-calculate INR pricing from Net Weight, or keep 0 to collect the Booking Advance Token at payment gateway checkout.
            </p>
            <div className="admin-fields">
              {PRICING_FIELDS.map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={draft[key] ?? ''}
                    onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                  />
                </label>
              ))}
            </div>

            <div className="admin-actions">
              <button type="submit" disabled={saving} className="btn-gold lg">
                <Save size={15} /> {saving ? 'SAVING…' : 'SAVE ALL CHANGES'}
              </button>
              <button type="button" disabled={saving} className="btn-outline" onClick={handleReset}>
                <RotateCcw size={14} /> RESET DEFAULTS
              </button>
            </div>
          </section>
        </form>
      ) : (
        <div className="orders-list">
          {!orders.length ? (
            <div className="state-box glass-panel">No customer orders yet.</div>
          ) : (
            orders.map((order) => (
              <article className="order-card glass-panel" key={order.id}>
                <div className="order-head">
                  <div>
                    <small className="eyebrow">
                      {order.payment_method?.toUpperCase()} · {order.payment_status?.toUpperCase()}
                    </small>
                    <h3 className="mono">{order.order_number}</h3>
                  </div>
                  <div className="admin-order-right">
                    <strong className="mono gold-text">{formatINR(order.total_amount)}</strong>
                    <span className="muted-copy">{formatDate(order.created_at)}</span>
                  </div>
                </div>
                <p>{order.customer_name} · {order.email} · {order.phone}</p>
                <p className="muted-copy">{order.address}</p>
                {order.payment_id && <p className="mono-sub">Transaction ID: {order.payment_id}</p>}
                <ul>
                  {order.items.map((item, idx) => (
                    <li key={idx}>
                      {item.item_name} — <span className="mono">{item.design_no || item.product_id}</span> × {item.quantity}
                    </li>
                  ))}
                </ul>
                <div className="admin-order-controls">
                  <label>
                    Order Status
                    <select
                      value={order.status}
                      onChange={(e) => handleOrderPatch(order.id, { status: e.target.value })}
                    >
                      <option>Awaiting payment</option>
                      <option>Confirmed &amp; Paid</option>
                      <option>Confirmed (Cash on Delivery)</option>
                      <option>Crafting in Atelier</option>
                      <option>Shipped</option>
                      <option>Delivered</option>
                      <option>Cancelled</option>
                    </select>
                  </label>
                  <label>
                    Payment Status
                    <select
                      value={order.payment_status}
                      onChange={(e) => handleOrderPatch(order.id, { payment_status: e.target.value })}
                    >
                      <option value="pending">pending</option>
                      <option value="paid">paid</option>
                      <option value="cod_pending">cod_pending</option>
                      <option value="failed">failed</option>
                      <option value="refunded">refunded</option>
                    </select>
                  </label>
                </div>
              </article>
            ))
          )}
        </div>
      )}
    </main>
  );
}
