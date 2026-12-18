import React, { useEffect, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  adminLogin,
  createAdminUser,
  deleteAdminUser,
  getAdminMe,
  getAdminOrders,
  getAdminRoles,
  getAdminUsers,
  resetAdminSettings,
  updateAdminOrder,
  updateAdminSettings,
  updateAdminUser,
} from '../api';
import { formatDate, formatINR, groupOf, iconOf, idOf, imageOf, nameOf, pick } from '../utils/catalogue';

const TEXT_FIELDS = [
  ['announcement_text', 'Top Announcement Bar Text'],
  ['brand_subtitle', 'Brand Subtitle (Navbar)'],
  ['store_fallback_name', 'Fallback Store Name (when API loading)'],
  ['hero_badge', 'Hero Live Badge Text'],
  ['hero_title_italic', 'Hero Italic Headline'],
  ['hero_subtitle', 'Hero Subtitle Paragraph'],
  ['hero_primary_cta', 'Hero Primary Button Text'],
  ['hero_secondary_cta', 'Hero Secondary Button Text'],
  ['showroom_address_label', 'Showroom Address Label'],
  ['showroom_phone_label', 'Showroom Phone Label'],
  ['showroom_email_label', 'Showroom Email Label'],
  ['showroom_status_label', 'Showroom Status Label'],
  ['collection_eyebrow', 'Home Collection Eyebrow'],
  ['collection_heading', 'Home Collection Heading'],
  ['collection_heading_italic', 'Home Collection Italic Word'],
  ['categories_eyebrow', 'Categories Strip Eyebrow'],
  ['products_eyebrow', 'Catalogue Page Eyebrow'],
  ['products_heading', 'Catalogue Page Heading'],
  ['products_heading_italic', 'Catalogue Page Italic Phrase'],
  ['products_subtitle', 'Catalogue Page Subtitle'],
  ['product_inquiry_note', 'Product Detail Inquiry Note'],
  ['checkout_eyebrow', 'Checkout Page Eyebrow'],
  ['checkout_heading', 'Checkout Page Heading'],
  ['checkout_heading_italic', 'Checkout Page Italic Word'],
  ['orders_eyebrow', 'Orders Page Eyebrow'],
  ['orders_heading', 'Orders Page Heading'],
  ['orders_heading_italic', 'Orders Page Italic Word'],
  ['orders_subtitle', 'Orders Page Subtitle'],
  ['footer_note', 'Footer Attribution Note'],
];

const PRICING_FIELDS = [
  ['gold_rate_per_gram', 'Gold Rate / Gram (INR, 0 = Price on Request)'],
  ['making_charge_percent', 'Making Charge (%)'],
  ['gst_percent', 'GST (%)'],
  ['booking_token_amount', 'Booking Advance Token (INR when item price is 0)'],
];

const SEEDED_HINT_ACCOUNTS = [
  ['superadmin', 'admin123', 'Level 5 · Super Admin'],
  ['manager', 'manager123', 'Level 4 · Store Manager'],
  ['merchandiser', 'merch123', 'Level 3 · Merchandising Lead'],
  ['orders', 'orders123', 'Level 2 · Order Manager'],
  ['viewer', 'viewer123', 'Level 1 · Audit Viewer'],
];

export default function AdminPage({ siteSettings, products = [], onSettingsChange }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('sl-admin-token') || '');
  const [adminUser, setAdminUser] = useState(null);
  const [roles, setRoles] = useState([]);
  const [username, setUsername] = useState('superadmin');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState('cms');
  const [draft, setDraft] = useState(siteSettings || {});
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [newUser, setNewUser] = useState({
    username: '',
    display_name: '',
    role: 'merchandising_lead',
    passcode: '',
  });

  useEffect(() => {
    setDraft(siteSettings || {});
  }, [siteSettings]);

  useEffect(() => {
    getAdminRoles().then(setRoles).catch(() => {});
  }, []);

  const hasPerm = (perm) => Boolean(adminUser?.permissions?.includes(perm));
  const isReadOnly = Boolean(adminUser && !hasPerm('cms') && !hasPerm('homepage') && !hasPerm('pricing') && !hasPerm('orders') && !hasPerm('users'));

  useEffect(() => {
    if (!token) {
      setAdminUser(null);
      return;
    }
    getAdminMe(token)
      .then((user) => {
        setAdminUser(user);
        if (!user.permissions.includes('cms') && !user.permissions.includes('homepage')) {
          setTab('orders');
        }
      })
      .catch(() => {
        sessionStorage.removeItem('sl-admin-token');
        setToken('');
        setAdminUser(null);
      });
  }, [token]);

  const loadOrders = async (activeToken) => {
    try {
      setOrders(await getAdminOrders(activeToken));
    } catch {
      /* handled by permission UI */
    }
  };

  const loadUsers = async (activeToken) => {
    try {
      setUsers(await getAdminUsers(activeToken));
    } catch {
      /* non-super-admin */
    }
  };

  useEffect(() => {
    if (!token || !adminUser) return;
    if (tab === 'orders' && (hasPerm('orders') || hasPerm('read_only'))) loadOrders(token);
    if (tab === 'users' && hasPerm('users')) loadUsers(token);
  }, [token, adminUser, tab]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await adminLogin(username, passcode);
      sessionStorage.setItem('sl-admin-token', res.token);
      setToken(res.token);
      setAdminUser(res.user);
      setPasscode('');
      if (!res.user.permissions.includes('cms') && !res.user.permissions.includes('homepage')) {
        setTab('orders');
      } else {
        setTab('cms');
      }
    } catch (err) {
      setAuthError(err.response?.data?.detail || 'Invalid username or passcode.');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      const payload = {};
      for (const [k, v] of Object.entries(draft)) {
        if (String(v ?? '') !== String(siteSettings?.[k] ?? '')) {
          payload[k] = String(v ?? '');
        }
      }
      if (!Object.keys(payload).length) {
        setNotice('No changes detected.');
        setSaving(false);
        return;
      }
      const updated = await updateAdminSettings(token, payload);
      onSettingsChange(updated);
      setNotice('Settings saved and applied live to the storefront.');
    } catch (err) {
      setNotice(err.response?.data?.detail || 'Permission denied or save failed.');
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
      setNotice('All storefront texts & settings reset to defaults.');
    } catch (err) {
      setNotice(err.response?.data?.detail || 'Reset requires Store Manager or Super Admin.');
    } finally {
      setSaving(false);
    }
  };

  const handleOrderPatch = async (orderId, patch) => {
    try {
      const updated = await updateAdminOrder(token, orderId, patch);
      setOrders((old) => old.map((o) => (o.id === orderId ? updated : o)));
      setNotice('Order status updated.');
    } catch (err) {
      setNotice(err.response?.data?.detail || 'Failed to update order status.');
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setNotice('');
    try {
      const created = await createAdminUser(token, newUser);
      setUsers((old) => [created, ...old]);
      setNewUser({ username: '', display_name: '', role: 'merchandising_lead', passcode: '' });
      setNotice(`Created admin user "${created.username}" (${created.role_label}).`);
    } catch (err) {
      setNotice(err.response?.data?.detail || 'Could not create admin user.');
    }
  };

  const handleUpdateUser = async (userId, patch) => {
    setNotice('');
    try {
      const updated = await updateAdminUser(token, userId, patch);
      setUsers((old) => old.map((u) => (u.id === userId ? updated : u)));
      setNotice(`Updated "${updated.username}".`);
    } catch (err) {
      setNotice(err.response?.data?.detail || 'Could not update user.');
    }
  };

  const handleDeleteUser = async (userId, uname) => {
    setNotice('');
    try {
      await deleteAdminUser(token, userId);
      setUsers((old) => old.filter((u) => u.id !== userId));
      setNotice(`Deleted admin user "${uname}".`);
    } catch (err) {
      setNotice(err.response?.data?.detail || 'Could not delete user.');
    }
  };

  const selectedHomeIds = String(draft.home_featured_design_ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const toggleHomeDesign = (designId) => {
    const exists = selectedHomeIds.includes(designId);
    const next = exists ? selectedHomeIds.filter((x) => x !== designId) : [...selectedHomeIds, designId];
    setDraft((old) => ({ ...old, home_featured_design_ids: next.join(',') }));
  };

  if (!token || !adminUser) {
    return (
      <main className="page-shell inner-page">
        <div className="admin-login glass-panel">
          <div className="success-icon">
            <Lock size={24} />
          </div>
          <p className="eyebrow">5-TIER ADMIN PORTAL</p>
          <h1>Admin <i>Sign In</i></h1>
          <p className="muted-copy">
            Sign in with your assigned admin level (Super Admin down to Audit Viewer).
          </p>

          <form onSubmit={handleLogin} className="checkout-form plain">
            <label>
              Username
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. superadmin"
              />
            </label>
            <label>
              Passcode
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter passcode"
              />
            </label>
            {authError && <p className="error-text">{authError}</p>}
            <button type="submit" className="btn-gold lg">UNLOCK ADMIN PANEL</button>
          </form>

          <div className="role-quick-fill">
            <small className="eyebrow">SEEDED AUTHORITY ACCOUNTS (CLICK TO FILL)</small>
            <div className="quick-accounts">
              {SEEDED_HINT_ACCOUNTS.map(([u, p, label]) => (
                <button
                  key={u}
                  type="button"
                  className="quick-account-btn"
                  onClick={() => {
                    setUsername(u);
                    setPasscode(p);
                  }}
                >
                  <b>{u}</b>
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell inner-page">
      <div className="inner-head">
        <div>
          <p className="eyebrow">
            <Shield size={11} /> LEVEL {adminUser.level} · {adminUser.role_label?.toUpperCase()}
          </p>
          <h1>Storefront <i>Admin.</i></h1>
          <p className="muted-copy">
            Signed in as <b>{adminUser.display_name}</b> (<span className="mono">{adminUser.username}</span>) · Permissions:{' '}
            <span className="mono">{adminUser.permissions.join(', ')}</span>
          </p>
        </div>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            sessionStorage.removeItem('sl-admin-token');
            setToken('');
            setAdminUser(null);
          }}
        >
          <LogOut size={14} /> SIGN OUT
        </button>
      </div>

      <div className="chip-scroller">
        {(hasPerm('cms') || hasPerm('read_only')) && (
          <button type="button" className={`filter-pill ${tab === 'cms' ? 'active' : ''}`} onClick={() => setTab('cms')}>
            <Settings size={14} /> Dynamic Texts &amp; Theme
          </button>
        )}
        {(hasPerm('homepage') || hasPerm('read_only')) && (
          <button
            type="button"
            className={`filter-pill ${tab === 'homepage' ? 'active' : ''}`}
            onClick={() => setTab('homepage')}
          >
            <ImageIcon size={14} /> Home Page Images
          </button>
        )}
        {(hasPerm('pricing') || hasPerm('read_only')) && (
          <button
            type="button"
            className={`filter-pill ${tab === 'pricing' ? 'active' : ''}`}
            onClick={() => setTab('pricing')}
          >
            <Sparkles size={14} /> Pricing &amp; GST
          </button>
        )}
        {(hasPerm('orders') || hasPerm('read_only')) && (
          <button
            type="button"
            className={`filter-pill ${tab === 'orders' ? 'active' : ''}`}
            onClick={() => setTab('orders')}
          >
            <ShoppingBag size={14} /> Orders &amp; Payments
          </button>
        )}
        {hasPerm('users') && (
          <button
            type="button"
            className={`filter-pill ${tab === 'users' ? 'active' : ''}`}
            onClick={() => setTab('users')}
          >
            <Users size={14} /> Admin Users (5 Tiers)
          </button>
        )}
      </div>

      {isReadOnly && (
        <div className="admin-toast glass-panel">
          Read-Only Mode (Level 1 Audit Viewer): You can inspect settings and orders, but edits require a higher role.
        </div>
      )}
      {notice && <div className="admin-toast glass-panel">{notice}</div>}

      {tab === 'cms' && (
        <form className="glass-panel admin-card" onSubmit={handleSaveSettings}>
          <h3>Dynamic Storefront Headings, Labels &amp; Default Theme</h3>
          <p className="muted-copy">
            Every heading and text not supplied by the SocioLedger APIs can be customized here.
          </p>
          <div className="admin-two-col">
            <div className="admin-fields">
              <label>
                <span>Default Storefront Theme</span>
                <select
                  disabled={!hasPerm('cms')}
                  value={draft.default_theme || 'dark'}
                  onChange={(e) => setDraft((old) => ({ ...old, default_theme: e.target.value }))}
                >
                  <option value="dark">Dark (Obsidian &amp; Gold)</option>
                  <option value="light">White / Light</option>
                </select>
              </label>
              {TEXT_FIELDS.slice(0, Math.ceil(TEXT_FIELDS.length / 2)).map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  {key.includes('subtitle') || key.includes('note') ? (
                    <textarea
                      disabled={!hasPerm('cms')}
                      value={draft[key] ?? ''}
                      onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      disabled={!hasPerm('cms')}
                      value={draft[key] ?? ''}
                      onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                    />
                  )}
                </label>
              ))}
            </div>
            <div className="admin-fields">
              {TEXT_FIELDS.slice(Math.ceil(TEXT_FIELDS.length / 2)).map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  {key.includes('subtitle') || key.includes('note') ? (
                    <textarea
                      disabled={!hasPerm('cms')}
                      value={draft[key] ?? ''}
                      onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      disabled={!hasPerm('cms')}
                      value={draft[key] ?? ''}
                      onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                    />
                  )}
                </label>
              ))}
            </div>
          </div>

          {hasPerm('cms') && (
            <div className="admin-actions">
              <button type="submit" disabled={saving} className="btn-gold lg">
                <Save size={15} /> {saving ? 'SAVING…' : 'SAVE TEXTS & HEADINGS'}
              </button>
              {hasPerm('pricing') && (
                <button type="button" disabled={saving} className="btn-outline" onClick={handleReset}>
                  <RotateCcw size={14} /> RESET ALL TO DEFAULTS
                </button>
              )}
            </div>
          )}
        </form>
      )}

      {tab === 'homepage' && (
        <form className="glass-panel admin-card" onSubmit={handleSaveSettings}>
          <h3>Home Page Image &amp; Design Selection (Live SocioLedger Designs)</h3>
          <p className="muted-copy">
            Decide which live SocioLedger design &amp; image appears in the Hero showcase and which designs appear in the Home Page grid.
          </p>

          <div className="admin-two-col">
            <div className="admin-fields">
              <label>
                <span>Hero Featured Design (from SocioLedger API)</span>
                <select
                  disabled={!hasPerm('homepage')}
                  value={draft.hero_featured_design_id || ''}
                  onChange={(e) => setDraft((old) => ({ ...old, hero_featured_design_id: e.target.value }))}
                >
                  <option value="">Auto (First design returned by API)</option>
                  {products.map((p) => (
                    <option key={idOf(p)} value={idOf(p)}>
                      {pick(p, ['design_no'], idOf(p))} — {nameOf(p)} ({groupOf(p)})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Hero Image Variant</span>
                <select
                  disabled={!hasPerm('homepage')}
                  value={draft.hero_image_source || 'photo'}
                  onChange={(e) => setDraft((old) => ({ ...old, hero_image_source: e.target.value }))}
                >
                  <option value="photo">Full Design Photo (`photo`)</option>
                  <option value="icon_photo_url">Icon Thumbnail (`icon_photo_url`)</option>
                  <option value="override">Custom Override URL below</option>
                </select>
              </label>

              <label>
                <span>Custom Hero Image URL (optional override)</span>
                <input
                  disabled={!hasPerm('homepage')}
                  value={draft.hero_image_override_url ?? ''}
                  onChange={(e) => setDraft((old) => ({ ...old, hero_image_override_url: e.target.value }))}
                  placeholder="https://... (leave empty to use SocioLedger design photo)"
                />
              </label>
            </div>

            <div className="admin-fields">
              <label>
                <span>Show Store Profile Bento Strip on Home Page</span>
                <select
                  disabled={!hasPerm('homepage')}
                  value={draft.home_show_bento || 'true'}
                  onChange={(e) => setDraft((old) => ({ ...old, home_show_bento: e.target.value }))}
                >
                  <option value="true">Visible</option>
                  <option value="false">Hidden</option>
                </select>
              </label>

              <label>
                <span>Show Categories Strip on Home Page</span>
                <select
                  disabled={!hasPerm('homepage')}
                  value={draft.home_show_categories || 'true'}
                  onChange={(e) => setDraft((old) => ({ ...old, home_show_categories: e.target.value }))}
                >
                  <option value="true">Visible</option>
                  <option value="false">Hidden</option>
                </select>
              </label>
            </div>
          </div>

          <div className="home-picker-head">
            <div>
              <small className="eyebrow">HOME PAGE COLLECTION DESIGNS</small>
              <p className="muted-copy">
                {selectedHomeIds.length
                  ? `${selectedHomeIds.length} design(s) selected to display on Home Page.`
                  : 'None pinned — currently displaying all live SocioLedger designs on Home Page.'}
              </p>
            </div>
            {hasPerm('homepage') && selectedHomeIds.length > 0 && (
              <button
                type="button"
                className="btn-outline sm"
                onClick={() => setDraft((old) => ({ ...old, home_featured_design_ids: '' }))}
              >
                SHOW ALL DESIGNS
              </button>
            )}
          </div>

          <div className="picker-grid">
            {products.map((p) => {
              const pid = idOf(p);
              const selected = selectedHomeIds.includes(pid);
              const src = imageOf(p) || iconOf(p);
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={!hasPerm('homepage')}
                  className={`picker-card ${selected ? 'selected' : ''}`}
                  onClick={() => toggleHomeDesign(pid)}
                >
                  <div className="picker-thumb">
                    {src ? <img src={src} alt={nameOf(p)} /> : <Sparkles size={20} />}
                    {selected && (
                      <span className="picker-check">
                        <Check size={12} />
                      </span>
                    )}
                  </div>
                  <div className="picker-meta">
                    <small className="mono">{pick(p, ['design_no'], pid)}</small>
                    <b>{nameOf(p)}</b>
                    <span>{groupOf(p)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {hasPerm('homepage') && (
            <div className="admin-actions">
              <button type="submit" disabled={saving} className="btn-gold lg">
                <Save size={15} /> {saving ? 'SAVING…' : 'SAVE HOME PAGE SELECTION'}
              </button>
            </div>
          )}
        </form>
      )}

      {tab === 'pricing' && (
        <form className="glass-panel admin-card" onSubmit={handleSaveSettings}>
          <h3>Checkout Valuation, Gold Rate &amp; GST</h3>
          <p className="muted-copy">
            Set Gold Rate &gt; 0 to auto-calculate INR pricing from Net Weight, or keep 0 to collect the refundable Booking Advance Token at checkout.
          </p>
          <div className="admin-fields">
            {PRICING_FIELDS.map(([key, label]) => (
              <label key={key}>
                <span>{label}</span>
                <input
                  disabled={!hasPerm('pricing')}
                  type="number"
                  min="0"
                  step="any"
                  value={draft[key] ?? ''}
                  onChange={(e) => setDraft((old) => ({ ...old, [key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
          {hasPerm('pricing') && (
            <div className="admin-actions">
              <button type="submit" disabled={saving} className="btn-gold lg">
                <Save size={15} /> {saving ? 'SAVING…' : 'SAVE PRICING SETTINGS'}
              </button>
            </div>
          )}
        </form>
      )}

      {tab === 'orders' && (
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
                      disabled={!hasPerm('orders')}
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
                      disabled={!hasPerm('orders')}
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

      {tab === 'users' && hasPerm('users') && (
        <div className="admin-cms-grid">
          <section className="glass-panel admin-card">
            <h3>Admin Users &amp; Authority Levels (Managed by Super Admin)</h3>
            <div className="role-legend">
              {roles.map((r) => (
                <div key={r.role} className="role-legend-item">
                  <span className="pill-gold">L{r.level} · {r.label}</span>
                  <small>{r.description}</small>
                </div>
              ))}
            </div>

            <div className="users-list">
              {users.map((u) => {
                const isSelf = u.id === adminUser.id;
                return (
                  <div key={u.id} className="user-row">
                    <div className="user-row-top">
                      <div>
                        <b>{u.display_name}</b>{' '}
                        <span className="mono-sub">@{u.username}</span>
                        {isSelf && <span className="pill-cad">YOU</span>}
                      </div>
                      <span className="pill-gold">L{u.level} · {u.role_label}</span>
                    </div>

                    <div className="user-row-controls">
                      <select
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                      >
                        {roles.map((r) => (
                          <option key={r.role} value={r.role}>
                            Level {r.level} — {r.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isSelf}
                        className="btn-outline sm"
                        onClick={() => handleUpdateUser(u.id, { is_active: !u.is_active })}
                      >
                        {u.is_active ? 'ACTIVE (DISABLE)' : 'DISABLED (ENABLE)'}
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          className="icon-btn danger"
                          aria-label={`Delete ${u.username}`}
                          onClick={() => handleDeleteUser(u.id, u.username)}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <form className="glass-panel admin-card" onSubmit={handleCreateUser}>
            <h3>Create New Admin User</h3>
            <div className="admin-fields">
              <label>
                <span>Username</span>
                <input
                  required
                  minLength="2"
                  value={newUser.username}
                  onChange={(e) => setNewUser((old) => ({ ...old, username: e.target.value }))}
                  placeholder="e.g. staff1"
                />
              </label>
              <label>
                <span>Display Name</span>
                <input
                  required
                  minLength="2"
                  value={newUser.display_name}
                  onChange={(e) => setNewUser((old) => ({ ...old, display_name: e.target.value }))}
                  placeholder="e.g. Priya Shah"
                />
              </label>
              <label>
                <span>Authority Level / Role</span>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser((old) => ({ ...old, role: e.target.value }))}
                >
                  {roles.map((r) => (
                    <option key={r.role} value={r.role}>
                      Level {r.level} — {r.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Initial Passcode</span>
                <input
                  required
                  type="password"
                  minLength="4"
                  value={newUser.passcode}
                  onChange={(e) => setNewUser((old) => ({ ...old, passcode: e.target.value }))}
                  placeholder="Minimum 4 characters"
                />
              </label>
            </div>
            <div className="admin-actions">
              <button type="submit" className="btn-gold lg full-w">
                <Plus size={15} /> CREATE ADMIN USER
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
