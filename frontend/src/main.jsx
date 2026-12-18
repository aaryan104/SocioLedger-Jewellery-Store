import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  Box,
  Building2,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  Gem,
  Home as HomeIcon,
  LayoutGrid,
  Mail,
  MapPin,
  Minus,
  Moon,
  Phone,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  createPaymentSession,
  getCategories,
  getCompany,
  getOrders,
  getProduct,
  getProducts,
  getSiteSettings,
} from './api';
import QuickInspectModal from './components/QuickInspectModal';
import BagDrawer from './components/BagDrawer';
import PaymentGatewayModal from './components/PaymentGatewayModal';
import AdminPage from './components/AdminPage';
import {
  cadOf,
  computeUnitPrice,
  formatDate,
  formatINR,
  formatPhone,
  formatWeight,
  groupOf,
  iconOf,
  idOf,
  imageOf,
  KNOWN_PRODUCT_KEYS,
  nameOf,
  pick,
  priceLabel,
  socialLinksOf,
} from './utils/catalogue';
import './style.css';

const DEFAULT_SETTINGS = {
  announcement_text: 'LIVE SOCIOLEDGER CATALOGUE',
  brand_subtitle: 'SOCIOLEDGER VAULT',
  store_fallback_name: 'SocioLedger Jewellery',
  default_theme: 'dark',
  hero_badge: 'SOCIOLEDGER LIVE VAULT',
  hero_title_italic: 'Fine Jewellery Collection.',
  hero_subtitle:
    'Explore live designs directly from the SocioLedger vault — complete with verified gross, less, carat, and net weights.',
  hero_primary_cta: 'EXPLORE COLLECTION',
  hero_secondary_cta: 'FULL CATALOGUE',
  hero_featured_design_id: '',
  hero_image_source: 'photo',
  hero_image_override_url: '',
  home_featured_design_ids: '',
  home_show_bento: 'true',
  home_show_categories: 'true',
  showroom_address_label: 'SHOWROOM ADDRESS',
  showroom_phone_label: 'DIRECT CONTACT',
  showroom_email_label: 'EMAIL',
  showroom_status_label: 'LIVE CHANNEL STATUS',
  collection_eyebrow: 'LIVE CATALOGUE',
  collection_heading: 'Curated',
  collection_heading_italic: 'Designs',
  categories_eyebrow: 'SOCIOLEDGER CATEGORIES',
  products_eyebrow: 'SOCIOLEDGER LIVE CATALOGUE',
  products_heading: 'Find your',
  products_heading_italic: 'forever piece.',
  products_subtitle:
    'Filtered live from SocioLedger designs with full weight specifications and CAD (.3dm) files.',
  product_inquiry_note:
    'Live specifications retrieved from SocioLedger. Contact the store for current gold rate valuation and custom sizing.',
  checkout_eyebrow: 'SECURE E-COMMERCE CHECKOUT',
  checkout_heading: 'Complete your',
  checkout_heading_italic: 'order.',
  orders_eyebrow: 'ORDER & PAYMENT HISTORY',
  orders_heading: 'Your',
  orders_heading_italic: 'orders.',
  orders_subtitle: 'Look up your orders and payment receipts by checkout email.',
  footer_note: 'Live catalogue powered by SocioLedger APIs',
  gold_rate_per_gram: '0',
  making_charge_percent: '0',
  gst_percent: '3',
  booking_token_amount: '5000',
};

const CartContext = createContext(null);
const useCart = () => useContext(CartContext);

function ProductImage({ src, fallbackSrc, alt }) {
  const [currentSrc, setCurrentSrc] = useState(src || fallbackSrc || '');

  useEffect(() => {
    setCurrentSrc(src || fallbackSrc || '');
  }, [src, fallbackSrc]);

  if (!currentSrc) {
    return (
      <div className="image-empty">
        <Sparkles size={30} />
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (fallbackSrc && currentSrc !== fallbackSrc) {
          setCurrentSrc(fallbackSrc);
        } else {
          setCurrentSrc('');
        }
      }}
    />
  );
}

function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sl-cart') || '[]');
    } catch {
      return [];
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('sl-cart', JSON.stringify(items));
  }, [items]);

  const add = (product) =>
    setItems((old) => {
      const id = idOf(product);
      const found = old.find((item) => item.id === id);
      return found
        ? old.map((item) => (item.id === id ? { ...item, quantity: item.quantity + 1 } : item))
        : [...old, { id, product, quantity: 1 }];
    });

  const change = (id, delta) =>
    setItems((old) =>
      old.map((item) => (item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item))
    );

  const remove = (id) => setItems((old) => old.filter((item) => item.id !== id));
  const clear = () => setItems([]);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        add,
        change,
        remove,
        clear,
        count,
        drawerOpen,
        setDrawerOpen,
      }}
    >
      {children}
      <BagDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        items={items}
        count={count}
        onChange={change}
        onRemove={remove}
      />
    </CartContext.Provider>
  );
}

function Header({ company, groups, siteSettings, theme, onToggleTheme, mobileSearchOpen, setMobileSearchOpen }) {
  const { count, setDrawerOpen } = useCart();
  const [term, setTerm] = useState('');
  const navigate = useNavigate();
  const phone = formatPhone(company);

  const submit = (e) => {
    e.preventDefault();
    const cleaned = term.trim();
    setMobileSearchOpen(false);
    navigate(cleaned ? `/products?q=${encodeURIComponent(cleaned)}` : '/products');
  };

  return (
    <header className="site-header">
      <div className="announcement-bar">
        <span>
          {siteSettings.announcement_text}
          {company?.company_name ? ` · ${company.company_name.toUpperCase()}` : ''}
          {phone ? ` · ${phone}` : ''}
        </span>
      </div>

      <div className="glass-nav">
        <div className="nav-inner">
          <Link className="brand-mark" to="/">
            {company?.company_logo ? (
              <img className="brand-logo" src={company.company_logo} alt={company.company_name || 'Store'} />
            ) : (
              <span className="brand-gem">
                <Gem size={18} />
              </span>
            )}
            <div>
              <strong>{company?.company_name || siteSettings.store_fallback_name}</strong>
              <small>{siteSettings.brand_subtitle}</small>
            </div>
          </Link>

          <nav className="desktop-nav" aria-label="Primary Navigation">
            <Link to="/products">All Pieces</Link>
            {groups.slice(0, 3).map((g) => (
              <Link key={g} to={`/products?group=${encodeURIComponent(g)}`}>
                {g}
              </Link>
            ))}
            <Link to="/orders">Orders</Link>
            <Link to="/admin">Admin</Link>
          </nav>

          <div className="nav-actions">
            <form className="desktop-search" onSubmit={submit}>
              <Search size={15} />
              <input
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search design no. or item…"
              />
            </form>

            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light (White) theme' : 'Switch to Dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Toggle Search"
            >
              {mobileSearchOpen ? <X size={19} /> : <Search size={19} />}
            </button>

            <button
              type="button"
              className="bag-trigger"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open Bag"
            >
              <ShoppingBag size={18} />
              <span className="bag-badge">{count}</span>
            </button>
          </div>
        </div>

        {mobileSearchOpen && (
          <form className="mobile-search-drawer" onSubmit={submit}>
            <Search size={16} />
            <input
              autoFocus
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search design no., item name, or group…"
            />
            <button type="submit" className="btn-gold-sm">GO</button>
          </form>
        )}
      </div>
    </header>
  );
}

function ProductCard({ product, siteSettings, onInspect }) {
  const { add } = useCart();
  const [addedFlash, setAddedFlash] = useState(false);
  const detailUrl = `/product/${encodeURIComponent(idOf(product))}`;
  const cadUrl = cadOf(product);

  const handleAdd = () => {
    add(product);
    setAddedFlash(true);
    setTimeout(() => setAddedFlash(false), 950);
  };

  return (
    <article className="product-card glass-panel">
      <div className="card-stage">
        <Link className="card-image-link" to={detailUrl}>
          <ProductImage src={imageOf(product)} fallbackSrc={iconOf(product)} alt={nameOf(product)} />
        </Link>
        {cadUrl && (
          <a className="cad-badge" href={cadUrl} target="_blank" rel="noreferrer" title="Download CAD (.3dm)">
            <Box size={11} /> CAD (.3dm)
          </a>
        )}
      </div>

      <div className="card-body">
        <div className="card-top-row">
          <span className="group-tag">{groupOf(product) || 'Catalogue'}</span>
          <span className="design-code">{pick(product, ['design_no'], '—')}</span>
        </div>

        <Link className="card-title" to={detailUrl}>
          {nameOf(product)}
        </Link>

        <p className="card-price">{priceLabel(product, siteSettings)}</p>

        <div className="weight-grid compact">
          <div className="weight-cell">
            <span>Gross Wt</span>
            <b>{formatWeight(product.gross_weight)}</b>
          </div>
          <div className="weight-cell">
            <span>Less Wt</span>
            <b>{formatWeight(product.less_weight)}</b>
          </div>
          <div className="weight-cell">
            <span>Carat</span>
            <b className="gold-text">{formatWeight(product.carat_weight, 'ct')}</b>
          </div>
          <div className="weight-cell">
            <span>Net Wt</span>
            <b>{formatWeight(product.net_weight)}</b>
          </div>
        </div>

        <div className="card-meta-foot">
          <span>Added {formatDate(product.created_at)}</span>
          {cadUrl && (
            <a href={cadUrl} target="_blank" rel="noreferrer" className="inline-gold-link">
              <Download size={12} /> .3DM
            </a>
          )}
        </div>

        <div className="card-cta-row">
          <button type="button" className={`btn-gold ${addedFlash ? 'added' : ''}`} onClick={handleAdd}>
            {addedFlash ? 'ADDED ✓' : 'ADD TO BAG'}
          </button>
          <button type="button" className="btn-outline" onClick={() => onInspect(product)}>
            QUICK VIEW
          </button>
        </div>
      </div>
    </article>
  );
}

function StoreBento({ company, productCount, categoryCount, siteSettings }) {
  const phone = formatPhone(company);
  const socials = socialLinksOf(company);

  return (
    <section className="bento-section" id="showroom">
      <div className="bento-grid">
        <div className="bento-card glass-panel">
          <MapPin size={18} className="gold-icon" />
          <div>
            <small>{siteSettings.showroom_address_label}</small>
            <p>{company?.company_address || 'Loading address…'}</p>
          </div>
        </div>

        <div className="bento-card glass-panel">
          <Phone size={18} className="gold-icon" />
          <div>
            <small>{siteSettings.showroom_phone_label}</small>
            <p className="mono">
              {phone ? <a href={`tel:${phone.replace(/\s+/g, '')}`}>{phone}</a> : 'Not listed'}
            </p>
          </div>
        </div>

        <div className="bento-card glass-panel">
          <Mail size={18} className="gold-icon" />
          <div>
            <small>{siteSettings.showroom_email_label}</small>
            <p className="break-word">
              {company?.company_email ? (
                <a href={`mailto:${company.company_email}`}>{company.company_email}</a>
              ) : (
                'Not listed'
              )}
            </p>
          </div>
        </div>

        <div className="bento-card glass-panel status-card">
          <span className="status-dot" aria-hidden="true" />
          <div>
            <small>{siteSettings.showroom_status_label}</small>
            <p className="gold-text">
              {company?.id ? `SocioLedger (${company.id})` : 'SocioLedger Online'} · {productCount} Designs · {categoryCount} Categories
            </p>
            {socials.length > 0 && (
              <div className="social-pills">
                {socials.map(([label, url]) => (
                  <a key={label} href={url} target="_blank" rel="noreferrer">
                    {label}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Home({ company, categories, products, groups, siteSettings, loading, error, onInspect }) {
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [cadOnly, setCadOnly] = useState(false);

  const curatedPool = useMemo(() => {
    const pinnedIds = String(siteSettings.home_featured_design_ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!pinnedIds.length) return products;
    const byId = new Map(products.map((p) => [idOf(p), p]));
    const pinned = pinnedIds.map((pid) => byId.get(pid)).filter(Boolean);
    return pinned.length ? pinned : products;
  }, [products, siteSettings.home_featured_design_ids]);

  const groupCounts = useMemo(() => {
    const map = {};
    for (const p of curatedPool) {
      const g = groupOf(p);
      if (g) map[g] = (map[g] || 0) + 1;
    }
    return map;
  }, [curatedPool]);

  const cadCount = useMemo(() => curatedPool.filter((p) => Boolean(cadOf(p))).length, [curatedPool]);

  const featured = useMemo(() => {
    const targetId = String(siteSettings.hero_featured_design_id || '').trim();
    if (targetId) {
      const found = products.find((p) => idOf(p) === targetId || String(p.design_no) === targetId);
      if (found) return found;
    }
    return curatedPool[0] || products[0] || null;
  }, [products, curatedPool, siteSettings.hero_featured_design_id]);

  const heroImageSrc = useMemo(() => {
    const mode = siteSettings.hero_image_source || 'photo';
    const override = String(siteSettings.hero_image_override_url || '').trim();
    if (mode === 'override' && override) return override;
    if (!featured) return override || '';
    if (mode === 'icon_photo_url') return iconOf(featured) || imageOf(featured);
    return imageOf(featured) || iconOf(featured);
  }, [featured, siteSettings.hero_image_source, siteSettings.hero_image_override_url]);

  const visibleProducts = useMemo(() => {
    return curatedPool.filter((p) => {
      if (cadOnly && !cadOf(p)) return false;
      if (selectedGroup !== 'ALL' && groupOf(p) !== selectedGroup) return false;
      return true;
    });
  }, [curatedPool, selectedGroup, cadOnly]);

  const showBento = siteSettings.home_show_bento !== 'false';
  const showCategories = siteSettings.home_show_categories !== 'false';

  return (
    <main className="page-shell">
      <section className="hero-section">
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="live-pill">
              <span className="status-dot sm" />
              {siteSettings.hero_badge}
            </span>
            <h1>
              {company?.company_name || siteSettings.store_fallback_name}
              <br />
              <i>{siteSettings.hero_title_italic}</i>
            </h1>
            <p className="hero-sub">{siteSettings.hero_subtitle}</p>

            <div className="hero-cta-row">
              <a className="btn-gold lg" href="#collection">
                {siteSettings.hero_primary_cta} <ArrowRight size={16} />
              </a>
              <Link className="btn-outline lg" to="/products">
                {siteSettings.hero_secondary_cta} ({products.length})
              </Link>
            </div>
          </div>

          <div className="hero-featured glass-panel">
            {featured ? (
              <Link className="hero-featured-link" to={`/product/${encodeURIComponent(idOf(featured))}`}>
                <div className="hero-featured-img">
                  <ProductImage
                    src={heroImageSrc}
                    fallbackSrc={iconOf(featured)}
                    alt={nameOf(featured)}
                  />
                </div>
                <div className="hero-featured-meta">
                  <span className="group-tag">
                    {groupOf(featured)} · {pick(featured, ['design_no'], '—')}
                  </span>
                  <strong>{nameOf(featured)}</strong>
                  <span className="mono-sub">
                    Gross {formatWeight(featured.gross_weight)} · Net {formatWeight(featured.net_weight)}
                  </span>
                </div>
              </Link>
            ) : (
              <div className="hero-featured-empty">
                <Sparkles size={34} />
                <span>{loading ? 'Loading featured design…' : 'SocioLedger Live Catalogue'}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {showBento && (
        <StoreBento
          company={company}
          productCount={products.length}
          categoryCount={categories.length}
          siteSettings={siteSettings}
        />
      )}

      <section className="collection-section" id="collection">
        <div className="section-head">
          <div>
            <p className="eyebrow">{siteSettings.collection_eyebrow}</p>
            <h2>
              {siteSettings.collection_heading} <i>{siteSettings.collection_heading_italic}</i>
            </h2>
          </div>
          <Link className="inline-gold-link" to="/products">
            Open Full Filter View <ArrowRight size={14} />
          </Link>
        </div>

        <div className="chip-scroller" role="tablist" aria-label="Item Groups">
          <button
            type="button"
            className={`filter-pill ${selectedGroup === 'ALL' && !cadOnly ? 'active' : ''}`}
            onClick={() => {
              setSelectedGroup('ALL');
              setCadOnly(false);
            }}
          >
            All Pieces ({curatedPool.length})
          </button>
          {groups
            .filter((g) => groupCounts[g] > 0)
            .map((g) => (
              <button
                key={g}
                type="button"
                className={`filter-pill ${selectedGroup === g && !cadOnly ? 'active' : ''}`}
                onClick={() => {
                  setCadOnly(false);
                  setSelectedGroup(g);
                }}
              >
                {g} ({groupCounts[g] || 0})
              </button>
            ))}
          {cadCount > 0 && (
            <button
              type="button"
              className={`filter-pill ${cadOnly ? 'active' : ''}`}
              onClick={() => {
                setSelectedGroup('ALL');
                setCadOnly((v) => !v);
              }}
            >
              CAD Ready ({cadCount})
            </button>
          )}
        </div>

        {showCategories && categories.length > 0 && (
          <div className="categories-block">
            <small className="eyebrow">
              {siteSettings.categories_eyebrow} ({categories.length})
            </small>
            <div className="chip-scroller">
              {categories.map((cat) => (
                <Link
                  key={cat.id || cat.name}
                  className="category-chip"
                  to={`/products?q=${encodeURIComponent(cat.name || '')}`}
                >
                  <span>{cat.name}</span>
                  {cat.id !== undefined && <small className="mono">#{cat.id}</small>}
                </Link>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="state-box glass-panel">Loading live designs from SocioLedger…</div>
        ) : error ? (
          <div className="state-box glass-panel error-text">{error}</div>
        ) : visibleProducts.length ? (
          <div className="product-grid">
            {visibleProducts.map((p) => (
              <ProductCard key={idOf(p)} product={p} siteSettings={siteSettings} onInspect={onInspect} />
            ))}
          </div>
        ) : (
          <div className="state-box glass-panel">No designs matched the current filter.</div>
        )}
      </section>
    </main>
  );
}

function ProductsPage({ allGroups, categories, siteSettings, onInspect }) {
  const [params, setParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [cadOnly, setCadOnly] = useState(false);

  const q = params.get('q') || '';
  const group = params.get('group') || '';
  const [searchInput, setSearchInput] = useState(q);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProducts({ q, group })
      .then((data) => {
        if (active) {
          setProducts(data);
          setError('');
        }
      })
      .catch(() => active && setError('Could not load the catalogue. Check the backend and try again.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [q, group]);

  const groups = useMemo(() => {
    const local = [...new Set(products.map(groupOf))].filter(Boolean);
    return [...new Set([...allGroups, ...local])];
  }, [allGroups, products]);

  const sortedProducts = useMemo(() => {
    const base = cadOnly ? products.filter((p) => Boolean(cadOf(p))) : [...products];
    if (sortBy === 'net-desc') {
      return [...base].sort((a, b) => (parseFloat(b.net_weight) || 0) - (parseFloat(a.net_weight) || 0));
    }
    if (sortBy === 'gross-desc') {
      return [...base].sort((a, b) => (parseFloat(b.gross_weight) || 0) - (parseFloat(a.gross_weight) || 0));
    }
    if (sortBy === 'newest') {
      return [...base].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    }
    return base;
  }, [products, cadOnly, sortBy]);

  const applySearch = (e) => {
    e.preventDefault();
    const next = {};
    if (searchInput.trim()) next.q = searchInput.trim();
    if (group) next.group = group;
    setParams(next);
  };

  return (
    <main className="page-shell inner-page">
      <div className="inner-head">
        <div>
          <p className="eyebrow">{siteSettings.products_eyebrow}</p>
          <h1>
            {siteSettings.products_heading} <i>{siteSettings.products_heading_italic}</i>
          </h1>
          <p className="muted-copy">{siteSettings.products_subtitle}</p>
        </div>

        <div className="sort-wrap">
          <label htmlFor="sort-select" className="eyebrow">SORT</label>
          <select id="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="featured">Default Order</option>
            <option value="net-desc">Net Weight: High to Low</option>
            <option value="gross-desc">Gross Weight: High to Low</option>
            <option value="newest">Newly Added</option>
          </select>
        </div>
      </div>

      <div className="toolbar-row">
        <form className="search-box glass-panel" onSubmit={applySearch}>
          <Search size={16} />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by design no., item name, or group…"
          />
          <button type="submit" className="btn-gold-sm">SEARCH</button>
        </form>
        {(q || group || cadOnly) && (
          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              setCadOnly(false);
              setParams({});
            }}
          >
            CLEAR FILTERS
          </button>
        )}
      </div>

      <div className="chip-scroller">
        <button
          type="button"
          className={`filter-pill ${!group && !cadOnly ? 'active' : ''}`}
          onClick={() => {
            setCadOnly(false);
            setParams(q ? { q } : {});
          }}
        >
          All Designs
        </button>
        {groups.map((g) => (
          <button
            key={g}
            type="button"
            className={`filter-pill ${g.toLowerCase() === group.toLowerCase() ? 'active' : ''}`}
            onClick={() => setParams({ ...(q ? { q } : {}), group: g })}
          >
            {g}
          </button>
        ))}
        <button
          type="button"
          className={`filter-pill ${cadOnly ? 'active' : ''}`}
          onClick={() => setCadOnly((v) => !v)}
        >
          CAD (.3dm)
        </button>
      </div>

      {!loading && !error && (
        <p className="result-count">
          Showing <span className="mono">{sortedProducts.length}</span> {sortedProducts.length === 1 ? 'design' : 'designs'}
          {group ? ` in ${group}` : ''}
          {q ? ` matching “${q}”` : ''}
        </p>
      )}

      {loading ? (
        <div className="state-box glass-panel">Loading designs from SocioLedger…</div>
      ) : error ? (
        <div className="state-box glass-panel error-text">{error}</div>
      ) : sortedProducts.length ? (
        <div className="product-grid">
          {sortedProducts.map((p) => (
            <ProductCard key={idOf(p)} product={p} siteSettings={siteSettings} onInspect={onInspect} />
          ))}
        </div>
      ) : (
        <div className="state-box glass-panel">
          <p>No designs matched your filter.</p>
          {categories.length > 0 && (
            <p className="muted-copy">
              Categories in SocioLedger: {categories.map((c) => c.name).join(' · ')}
            </p>
          )}
        </div>
      )}
    </main>
  );
}

function ProductPage({ siteSettings }) {
  const { id } = useParams();
  const { add, setDrawerOpen } = useCart();
  const [product, setProduct] = useState(null);
  const [activeImage, setActiveImage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setProduct(null);
    setError('');
    getProduct(id)
      .then((data) => {
        setProduct(data);
        setActiveImage(imageOf(data));
      })
      .catch(() => setError('Design not found.'));
  }, [id]);

  if (error) {
    return (
      <main className="page-shell inner-page">
        <div className="state-box glass-panel error-text">{error}</div>
        <Link className="btn-outline" to="/products">Back to collection</Link>
      </main>
    );
  }
  if (!product) {
    return (
      <main className="page-shell inner-page">
        <div className="state-box glass-panel">Loading design details…</div>
      </main>
    );
  }

  const mainPhoto = pick(product, ['photo', 'image', 'image_url'], '');
  const iconPhoto = iconOf(product);
  const cadUrl = cadOf(product);
  const extraEntries = Object.entries(product).filter(
    ([key, val]) => !KNOWN_PRODUCT_KEYS.has(key) && val !== null && val !== undefined && val !== ''
  );

  const specs = [
    ['Design ID', product.id || '—'],
    ['Design No', pick(product, ['design_no'], '—')],
    ['Item Name', nameOf(product)],
    ['Item Group', groupOf(product) || '—'],
    ['Gross Weight', formatWeight(product.gross_weight)],
    ['Less Weight', formatWeight(product.less_weight)],
    ['Carat Weight', formatWeight(product.carat_weight, 'ct')],
    ['Net Weight', formatWeight(product.net_weight)],
    ['Created At', formatDate(product.created_at)],
    ...extraEntries.map(([k, v]) => [k.replace(/_/g, ' '), typeof v === 'object' ? JSON.stringify(v) : String(v)]),
  ];

  return (
    <main className="page-shell inner-page">
      <Link className="back-link" to="/products">← Back to collection</Link>

      <div className="detail-layout">
        <div>
          <div className="detail-stage glass-panel">
            <ProductImage src={activeImage || mainPhoto} fallbackSrc={iconPhoto} alt={nameOf(product)} />
          </div>

          {(mainPhoto || iconPhoto) && (
            <div className="thumb-strip">
              {mainPhoto && (
                <button
                  type="button"
                  className={activeImage === mainPhoto ? 'thumb selected' : 'thumb'}
                  onClick={() => setActiveImage(mainPhoto)}
                >
                  <img src={mainPhoto} alt="Full design" />
                  <span>Full Photo</span>
                </button>
              )}
              {iconPhoto && (
                <button
                  type="button"
                  className={activeImage === iconPhoto ? 'thumb selected' : 'thumb'}
                  onClick={() => setActiveImage(iconPhoto)}
                >
                  <img src={iconPhoto} alt="Icon thumbnail" />
                  <span>Icon Preview</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="detail-panel glass-panel">
          <div className="badge-row">
            <span className="pill-gold">{groupOf(product) || 'Catalogue'}</span>
            {cadUrl && (
              <span className="pill-cad">
                <Box size={12} /> CAD (.3dm)
              </span>
            )}
          </div>
          <p className="mono-id">DESIGN {pick(product, ['design_no'], '—')}</p>
          <h1>{nameOf(product)}</h1>
          <h3 className="modal-price">{priceLabel(product, siteSettings)}</h3>
          <p className="muted-copy">{siteSettings.product_inquiry_note}</p>

          <div className="detail-actions">
            <button
              type="button"
              className="btn-gold lg"
              onClick={() => {
                add(product);
                setDrawerOpen(true);
              }}
            >
              ADD TO BAG
            </button>
            {cadUrl && (
              <a className="btn-outline lg" href={cadUrl} target="_blank" rel="noreferrer">
                <Download size={16} /> DOWNLOAD .3DM CAD
              </a>
            )}
          </div>

          <dl className="spec-list">
            {specs.map(([label, val]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{val}</dd>
              </div>
            ))}
            <div>
              <dt>CAD File</dt>
              <dd>
                {cadUrl ? (
                  <a className="inline-gold-link" href={cadUrl} target="_blank" rel="noreferrer">
                    Open / Download (.3dm) <ExternalLink size={12} />
                  </a>
                ) : (
                  'Not available'
                )}
              </dd>
            </div>
            <div>
              <dt>Photo URL</dt>
              <dd>
                {mainPhoto ? (
                  <a className="inline-gold-link" href={mainPhoto} target="_blank" rel="noreferrer">
                    Open Full Photo <ExternalLink size={12} />
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt>Icon Photo URL</dt>
              <dd>
                {iconPhoto ? (
                  <a className="inline-gold-link" href={iconPhoto} target="_blank" rel="noreferrer">
                    Open Icon Image <ExternalLink size={12} />
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </main>
  );
}

function CartPage({ siteSettings }) {
  const { items, change, remove, count } = useCart();
  const navigate = useNavigate();

  const totalNet = items.reduce((sum, i) => sum + (parseFloat(i.product?.net_weight) || 0) * i.quantity, 0);
  const totalGross = items.reduce((sum, i) => sum + (parseFloat(i.product?.gross_weight) || 0) * i.quantity, 0);
  const itemSubtotal = items.reduce((sum, i) => sum + (computeUnitPrice(i.product, siteSettings) || 0) * i.quantity, 0);

  return (
    <main className="page-shell inner-page">
      <p className="eyebrow">YOUR SELECTION</p>
      <h1>Your <i>bag.</i> ({count})</h1>

      {!items.length ? (
        <div className="state-box glass-panel">
          <p>Your bag is empty.</p>
          <Link className="btn-gold" to="/products">EXPLORE DESIGNS</Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-list">
            {items.map(({ id, product, quantity }) => (
              <div className="cart-row glass-panel" key={id}>
                <div className="cart-thumb">
                  <ProductImage src={imageOf(product)} fallbackSrc={iconOf(product)} alt={nameOf(product)} />
                </div>
                <div className="cart-info">
                  <small>{groupOf(product) || 'Catalogue'} · DESIGN {pick(product, ['design_no'], '—')}</small>
                  <b>{nameOf(product)}</b>
                  <span className="mono-sub">
                    Gross {formatWeight(product.gross_weight)} · Net {formatWeight(product.net_weight)}
                  </span>
                  <div className="qty-bar">
                    <button type="button" onClick={() => change(id, -1)} aria-label="Decrease">
                      <Minus size={13} />
                    </button>
                    <span className="mono">{quantity}</span>
                    <button type="button" onClick={() => change(id, 1)} aria-label="Increase">
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
                <button type="button" className="btn-outline sm" onClick={() => remove(id)}>REMOVE</button>
              </div>
            ))}
          </div>

          <aside className="summary-card glass-panel">
            <h3>ORDER SUMMARY</h3>
            <div className="summary-rows">
              <div><span>Selected Pieces</span><b className="mono">{count}</b></div>
              <div><span>Total Gross Weight</span><b className="mono">{totalGross.toFixed(3)} g</b></div>
              <div><span>Total Net Weight</span><b className="mono gold-text">{totalNet.toFixed(3)} g</b></div>
              {itemSubtotal > 0 && (
                <div><span>Estimated Subtotal</span><b className="mono gold-text">{formatINR(itemSubtotal)}</b></div>
              )}
            </div>
            <p className="muted-copy">Proceed to checkout to pay via UPI, Card, NetBanking, or Cash on Delivery.</p>
            <button type="button" className="btn-gold full-w" onClick={() => navigate('/checkout')}>
              PROCEED TO CHECKOUT
            </button>
          </aside>
        </div>
      )}
    </main>
  );
}

const PAYMENT_OPTIONS = [
  { id: 'upi', label: 'UPI / QR (GPay, PhonePe)', icon: Smartphone },
  { id: 'card', label: 'Credit / Debit Card', icon: CreditCard },
  { id: 'netbanking', label: 'NetBanking', icon: Building2 },
  { id: 'cod', label: 'Cash / Pay at Showroom', icon: Banknote },
];

function CheckoutPage({ company, siteSettings }) {
  const { items, clear, count } = useCart();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    customer_name: '',
    email: localStorage.getItem('sl-last-email') || '',
    phone: '',
    address: '',
  });
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [gatewaySession, setGatewaySession] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const gstPct = parseFloat(siteSettings?.gst_percent) || 3;
  const bookingToken = parseFloat(siteSettings?.booking_token_amount) || 5000;
  const computedSubtotal = items.reduce(
    (sum, i) => sum + (computeUnitPrice(i.product, siteSettings) || 0) * i.quantity,
    0
  );
  const isBookingToken = computedSubtotal <= 0;
  const subtotal = isBookingToken ? bookingToken : computedSubtotal;
  const gst = Math.round(subtotal * (gstPct / 100) * 100) / 100;
  const total = Math.round((subtotal + gst) * 100) / 100;

  const update = (e) => setForm((old) => ({ ...old, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = await createPaymentSession({
        ...form,
        payment_method: paymentMethod,
        items: items.map(({ id, product, quantity }) => ({
          product_id: id,
          design_no: String(pick(product, ['design_no'])),
          item_name: nameOf(product),
          photo: imageOf(product),
          net_weight: String(pick(product, ['net_weight'], '')),
          unit_price: computeUnitPrice(product, siteSettings) || 0,
          quantity,
        })),
      });
      localStorage.setItem('sl-last-email', form.email);

      if (paymentMethod === 'cod') {
        clear();
        navigate('/order-success', { state: { order: session.order } });
      } else {
        setGatewaySession(session);
      }
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? detail.map((d) => d.msg).join(', ')
          : detail || 'Could not start checkout. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  if (!items.length) {
    return (
      <main className="page-shell inner-page">
        <div className="state-box glass-panel">
          <p>Your bag is empty.</p>
          <Link className="btn-gold" to="/products">BROWSE DESIGNS</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell inner-page">
      <p className="eyebrow">{siteSettings.checkout_eyebrow}</p>
      <h1>
        {siteSettings.checkout_heading} <i>{siteSettings.checkout_heading_italic}</i>
      </h1>

      <div className="cart-layout">
        <form className="checkout-form glass-panel" onSubmit={submit}>
          <label>
            Full name
            <input required minLength="2" name="customer_name" value={form.customer_name} onChange={update} />
          </label>
          <label>
            Email
            <input required type="email" name="email" value={form.email} onChange={update} />
          </label>
          <label>
            Phone
            <input required minLength="7" name="phone" value={form.phone} onChange={update} />
          </label>
          <label>
            Delivery address
            <textarea required minLength="8" name="address" value={form.address} onChange={update} />
          </label>

          <div className="pay-methods">
            <span className="eyebrow">PAYMENT METHOD</span>
            <div className="pay-method-grid">
              {PAYMENT_OPTIONS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`pay-method-btn ${paymentMethod === id ? 'selected' : ''}`}
                  onClick={() => setPaymentMethod(id)}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {error && <p className="error-text">{String(error)}</p>}
          <button disabled={busy} className="btn-gold lg">
            <ShieldCheck size={16} />
            {busy
              ? 'INITIALIZING GATEWAY…'
              : paymentMethod === 'cod'
                ? `CONFIRM COD ORDER (${formatINR(total)})`
                : `PROCEED TO PAY ${formatINR(total)}`}
          </button>
        </form>

        <aside className="summary-card glass-panel">
          <h3>PAYMENT BREAKDOWN</h3>
          <div className="summary-rows">
            <div><span>Items</span><b className="mono">{count}</b></div>
            <div>
              <span>{isBookingToken ? 'Advance Booking Token' : 'Catalogue Subtotal'}</span>
              <b className="mono">{formatINR(subtotal)}</b>
            </div>
            <div><span>GST ({gstPct}%)</span><b className="mono">{formatINR(gst)}</b></div>
            <div><span>Total Payable</span><b className="mono gold-text">{formatINR(total)}</b></div>
          </div>
          {isBookingToken && (
            <p className="muted-copy">
              Live SocioLedger items are Quote-on-Request unless an Admin Gold Rate is configured in /admin. This checkout collects a refundable booking token.
            </p>
          )}
        </aside>
      </div>

      <PaymentGatewayModal
        session={gatewaySession}
        company={company}
        onCancel={() => setGatewaySession(null)}
        onSuccess={(paidOrder) => {
          setGatewaySession(null);
          clear();
          navigate('/order-success', { state: { order: paidOrder } });
        }}
      />
    </main>
  );
}

function SuccessPage() {
  const { state } = useLocation();
  const order = state?.order;

  return (
    <main className="page-shell inner-page success-page">
      <div className="success-box glass-panel">
        <div className="success-icon">
          <Check size={32} />
        </div>
        <p className="eyebrow">ORDER CONFIRMED</p>
        <h1>Thank you for your order.</h1>
        <p className="muted-copy">Your order and payment receipt have been recorded.</p>
        {order && (
          <div className="order-summary-box">
            <h3>Order Reference: <span className="mono gold-text">{order.order_number}</span></h3>
            <p>
              Status: <b>{order.status}</b> · Payment: <span className="mono">{order.payment_method?.toUpperCase()} ({order.payment_status})</span>
            </p>
            {order.payment_id && <p className="mono-sub">Transaction ID: {order.payment_id}</p>}
            <p>Total Paid / Payable: <strong className="mono gold-text">{formatINR(order.total_amount)}</strong></p>
            {order.customer_name && <p>{order.customer_name} ({order.email}) · {order.phone}</p>}
            {order.address && <p>{order.address}</p>}
            {Array.isArray(order.items) && order.items.length > 0 && (
              <ul>
                {order.items.map((item, idx) => (
                  <li key={idx}>{item.item_name} ({item.design_no || item.product_id}) × {item.quantity}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="hero-cta-row center">
          <Link className="btn-gold" to="/products">CONTINUE EXPLORING</Link>
          <Link className="btn-outline" to="/orders">VIEW ORDER HISTORY</Link>
        </div>
      </div>
    </main>
  );
}

function OrdersPage({ siteSettings }) {
  const [email, setEmail] = useState(() => localStorage.getItem('sl-last-email') || '');
  const [orders, setOrders] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchOrders = async (targetEmail) => {
    if (!targetEmail.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await getOrders(targetEmail.trim());
      setOrders(data);
      setSearched(true);
      localStorage.setItem('sl-last-email', targetEmail.trim());
    } catch {
      setError('Could not fetch orders. Please enter a valid email.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (email) fetchOrders(email);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    fetchOrders(email);
  };

  return (
    <main className="page-shell inner-page">
      <p className="eyebrow">{siteSettings.orders_eyebrow}</p>
      <h1>
        {siteSettings.orders_heading} <i>{siteSettings.orders_heading_italic}</i>
      </h1>
      <p className="muted-copy">{siteSettings.orders_subtitle}</p>

      <form className="search-box glass-panel" onSubmit={submit}>
        <Mail size={16} />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter checkout email address…"
        />
        <button type="submit" className="btn-gold-sm">FIND ORDERS</button>
      </form>

      {loading && <div className="state-box glass-panel">Looking up orders…</div>}
      {error && <div className="state-box glass-panel error-text">{error}</div>}
      {!loading && searched && !orders.length && (
        <div className="state-box glass-panel">No orders found for {email}.</div>
      )}

      <div className="orders-list">
        {orders.map((order) => (
          <article className="order-card glass-panel" key={order.id}>
            <div className="order-head">
              <div>
                <small className="eyebrow">
                  {order.status} · {order.payment_method?.toUpperCase()} ({order.payment_status})
                </small>
                <h3 className="mono">{order.order_number}</h3>
              </div>
              <div className="admin-order-right">
                <strong className="mono gold-text">{formatINR(order.total_amount)}</strong>
                <span className="muted-copy">{formatDate(order.created_at)}</span>
              </div>
            </div>
            <p>{order.customer_name} · {order.email}{order.phone ? ` · ${order.phone}` : ''}</p>
            {order.payment_id && <p className="mono-sub">Transaction ID: {order.payment_id}</p>}
            {order.address && <p className="muted-copy">{order.address}</p>}
            <ul>
              {order.items.map((item, idx) => (
                <li key={idx}>
                  {item.item_name} — Design <span className="mono">{item.design_no || '—'}</span> × {item.quantity}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </main>
  );
}

function MobileBottomNav({ onSearchClick }) {
  const { pathname } = useLocation();
  const { count, setDrawerOpen } = useCart();

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
      <Link to="/" className={pathname === '/' ? 'active' : ''}>
        <HomeIcon size={19} />
        <span>Home</span>
      </Link>
      <Link to="/products" className={pathname.startsWith('/product') ? 'active' : ''}>
        <LayoutGrid size={19} />
        <span>Catalogue</span>
      </Link>
      <button type="button" onClick={onSearchClick}>
        <Search size={19} />
        <span>Search</span>
      </button>
      <Link to="/orders" className={pathname === '/orders' ? 'active' : ''}>
        <ReceiptText size={19} />
        <span>Orders</span>
      </Link>
      <button type="button" className="bag-nav-btn" onClick={() => setDrawerOpen(true)}>
        <ShoppingBag size={19} />
        {count > 0 && <span className="bottom-badge">{count}</span>}
        <span>Bag</span>
      </button>
    </nav>
  );
}

function AppShell() {
  const [company, setCompany] = useState(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [siteSettings, setSiteSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inspectProduct, setInspectProduct] = useState(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('sl-theme') || 'dark');
  const { add } = useCart();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#ffffff' : '#141312');
  }, [theme]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([getCompany(), getCategories(), getProducts(), getSiteSettings()]).then(
      ([compRes, catRes, prodRes, cfgRes]) => {
        if (!active) return;
        if (compRes.status === 'fulfilled') setCompany(compRes.value);
        if (catRes.status === 'fulfilled') setCategories(catRes.value);
        if (cfgRes.status === 'fulfilled' && cfgRes.value) {
          setSiteSettings((old) => ({ ...old, ...cfgRes.value }));
          if (!localStorage.getItem('sl-theme') && cfgRes.value.default_theme) {
            setTheme(cfgRes.value.default_theme);
          }
        }
        if (prodRes.status === 'fulfilled') {
          setProducts(prodRes.value);
          setError('');
        } else {
          setError('Unable to reach backend /api/products. Start the FastAPI server and refresh.');
        }
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('sl-theme', next);
      return next;
    });
  };

  const groups = useMemo(() => [...new Set(products.map(groupOf))].filter(Boolean), [products]);
  const phone = formatPhone(company);
  const socials = socialLinksOf(company);

  return (
    <>
      <Header
        company={company}
        groups={groups}
        siteSettings={siteSettings}
        theme={theme}
        onToggleTheme={toggleTheme}
        mobileSearchOpen={mobileSearchOpen}
        setMobileSearchOpen={setMobileSearchOpen}
      />

      <Routes>
        <Route
          path="/"
          element={
            <Home
              company={company}
              categories={categories}
              products={products}
              groups={groups}
              siteSettings={siteSettings}
              loading={loading}
              error={error}
              onInspect={setInspectProduct}
            />
          }
        />
        <Route
          path="/products"
          element={
            <ProductsPage
              allGroups={groups}
              categories={categories}
              siteSettings={siteSettings}
              onInspect={setInspectProduct}
            />
          }
        />
        <Route path="/product/:id" element={<ProductPage siteSettings={siteSettings} />} />
        <Route path="/cart" element={<CartPage siteSettings={siteSettings} />} />
        <Route path="/checkout" element={<CheckoutPage company={company} siteSettings={siteSettings} />} />
        <Route path="/order-success" element={<SuccessPage />} />
        <Route path="/orders" element={<OrdersPage siteSettings={siteSettings} />} />
        <Route
          path="/admin"
          element={
            <AdminPage
              siteSettings={siteSettings}
              products={products}
              onSettingsChange={setSiteSettings}
            />
          }
        />
        <Route
          path="*"
          element={
            <main className="page-shell inner-page">
              <h1>Page not found</h1>
              <Link className="btn-gold" to="/">RETURN HOME</Link>
            </main>
          }
        />
      </Routes>

      <footer className="site-footer">
        <div className="footer-inner">
          <div>
            <strong>{company?.company_name || siteSettings.store_fallback_name}</strong>
            {company?.company_address && <p>{company.company_address}</p>}
            <p className="footer-contact">
              {phone && <span>{phone}</span>}
              {company?.company_email && <span>{company.company_email}</span>}
            </p>
          </div>

          <div className="footer-links">
            <Link to="/products">Catalogue</Link>
            <Link to="/orders">Orders</Link>
            <Link to="/cart">Bag</Link>
            <Link to="/admin">Admin</Link>
            {socials.map(([label, url]) => (
              <a key={label} href={url} target="_blank" rel="noreferrer">{label}</a>
            ))}
          </div>

          <small className="footer-note">{siteSettings.footer_note}</small>
        </div>
      </footer>

      <MobileBottomNav
        onSearchClick={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setMobileSearchOpen(true);
        }}
      />

      <QuickInspectModal
        product={inspectProduct}
        siteSettings={siteSettings}
        onClose={() => setInspectProduct(null)}
        onAdd={(p) => add(p)}
      />
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <CartProvider>
        <AppShell />
      </CartProvider>
    </BrowserRouter>
  </React.StrictMode>
);
