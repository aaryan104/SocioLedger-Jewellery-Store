import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Search, Sparkles, Check } from 'lucide-react';
import { getCategories, getCompany, getProduct, getProducts, placeOrder } from './api';
import './style.css';

const CartContext = createContext(null);
const useCart = () => useContext(CartContext);
const pick = (p, keys, fallback = '') => {
  for (const key of keys) if (p?.[key] !== null && p?.[key] !== undefined && p?.[key] !== '') return p[key];
  return fallback;
};
const idOf = p => String(pick(p, ['id', 'uuid', 'design_no'], 'unknown'));
const nameOf = p => pick(p, ['item_name', 'name', 'design_name'], 'Jewellery design');
const imageOf = p => pick(p, ['photo', 'image', 'image_url', 'icon_photo_url'], '');
const groupOf = p => pick(p, ['item_group_name', 'category_name', 'group_name'], 'Fine Jewellery');
const priceOf = p => pick(p, ['selling_price', 'sale_price', 'price', 'mrp', 'amount'], null);
const priceLabel = p => priceOf(p) == null ? 'Price on request' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(priceOf(p)) || 0);

function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sl-cart') || '[]'); } catch { return []; }
  });
  useEffect(() => localStorage.setItem('sl-cart', JSON.stringify(items)), [items]);
  const add = product => setItems(old => {
    const id = idOf(product);
    const found = old.find(item => item.id === id);
    return found ? old.map(item => item.id === id ? { ...item, quantity: item.quantity + 1 } : item) : [...old, { id, product, quantity: 1 }];
  });
  const change = (id, delta) => setItems(old => old.map(item => item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item));
  const remove = id => setItems(old => old.filter(item => item.id !== id));
  const clear = () => setItems([]);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return <CartContext.Provider value={{ items, add, change, remove, clear, count }}>{children}</CartContext.Provider>;
}

function Header({ company }) {
  const { count } = useCart();
  const [term, setTerm] = useState('');
  const navigate = useNavigate();
  const submit = e => { e.preventDefault(); navigate(`/products?q=${encodeURIComponent(term)}`); };
  return <header className="header">
    <div className="topline">COMPLIMENTARY SHIPPING ON SELECT ORDERS · MADE WITH MEANING</div>
    <div className="nav">
      <nav><Link to="/products">SHOP ALL</Link><Link to="/products?group=RING">RINGS</Link><Link to="/products?group=NECKLACE">NECKLACES</Link></nav>
      <Link className="brand" to="/">{company?.company_name || 'RAJ LAXMI'}<small>FINE JEWELLERY</small></Link>
      <div className="actions"><form onSubmit={submit}><Search size={16}/><input value={term} onChange={e => setTerm(e.target.value)} placeholder="Search designs"/></form><Link to="/cart"><ShoppingBag size={18}/> BAG ({count})</Link></div>
    </div>
  </header>;
}

function ProductCard({ product }) {
  const { add } = useCart();
  return <article className="product-card">
    <Link className="product-image" to={`/product/${encodeURIComponent(idOf(product))}`}>
      {imageOf(product) ? <img src={imageOf(product)} alt={nameOf(product)} loading="lazy"/> : <Sparkles size={36}/>}
    </Link>
    <div className="product-meta"><div><small>{groupOf(product)}</small><Link to={`/product/${encodeURIComponent(idOf(product))}`}>{nameOf(product)}</Link><small>DESIGN {pick(product, ['design_no'], '—')}</small></div><span>{priceLabel(product)}</span></div>
    <button className="small-button" onClick={() => add(product)}>ADD TO BAG</button>
  </article>;
}

function Home({ company, categories, products }) {
  return <main>
    <section className="hero"><p className="eyebrow">THE ART OF EVERYDAY ELEGANCE</p><h1>Jewellery<br/><i>with a story.</i></h1><p>Thoughtfully crafted designs for the moments that become memories.</p><Link className="button dark" to="/products">EXPLORE THE COLLECTION <ArrowRight size={16}/></Link></section>
    <section className="section"><p className="eyebrow">A LITTLE ABOUT US</p><h2>{company?.company_name || 'Raj Laxmi'} <i>— where craft meets character.</i></h2><p>{company?.company_address || 'Discover a considered collection of jewellery designs.'}</p></section>
    <section className="section"><div className="section-heading"><div><p className="eyebrow">CURATED FOR YOU</p><h2>Explore the <i>collection</i></h2></div><Link to="/products">VIEW ALL DESIGNS →</Link></div>
      <div className="chips">{categories.slice(0, 8).map(category => <Link key={category.id || category.uuid || category.name} to={`/products?q=${encodeURIComponent(category.name || '')}`}>{category.name}</Link>)}</div>
      <div className="product-grid">{products.slice(0, 4).map(product => <ProductCard key={idOf(product)} product={product}/>)}</div>
    </section>
  </main>;
}

function ProductsPage() {
  const [params, setParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const q = params.get('q') || '';
  const group = params.get('group') || '';
  useEffect(() => {
    let active = true;
    setLoading(true);
    getProducts({ q, group }).then(data => { if (active) { setProducts(data); setError(''); } })
      .catch(() => active && setError('Could not load the catalogue. Check the backend and try again.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [q, group]);
  const groups = useMemo(() => [...new Set(products.map(groupOf))].filter(Boolean), [products]);
  return <main className="page"><p className="eyebrow">THE RAJ LAXMI EDIT</p><h1>Find your <i>forever piece.</i></h1><p>Explore designs directly from the SocioLedger catalogue.</p>
    <div className="filters"><button onClick={() => setParams(q ? { q } : {})}>ALL DESIGNS</button>{groups.map(g => <button key={g} className={g === group ? 'selected' : ''} onClick={() => setParams({ ...(q ? { q } : {}), group: g })}>{g}</button>)}</div>
    {loading ? <p className="notice">Loading designs from SocioLedger…</p> : error ? <p className="error">{error}</p> : products.length ? <div className="product-grid">{products.map(product => <ProductCard key={idOf(product)} product={product}/>)}</div> : <p className="notice">No designs found. Try another search.</p>}
  </main>;
}

function ProductPage() {
  const { id } = useParams();
  const { add } = useCart();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { getProduct(id).then(setProduct).catch(() => setError('Design not found.')); }, [id]);
  if (error) return <main className="page"><p className="error">{error}</p><Link to="/products">Back to collection</Link></main>;
  if (!product) return <main className="page"><p className="notice">Loading design…</p></main>;
  return <main className="page detail"><div className="detail-image">{imageOf(product) ? <img src={imageOf(product)} alt={nameOf(product)}/> : <Sparkles/>}</div><div><p className="eyebrow">{groupOf(product)} · {pick(product, ['design_no'], 'DESIGN')}</p><h1>{nameOf(product)}</h1><h3>{priceLabel(product)}</h3><p>Connect with the store for availability, pricing and customisation details.</p><button className="button dark" onClick={() => add(product)}>ADD TO BAG</button><dl>{[['Gross weight', 'gross_weight'], ['Less weight', 'less_weight'], ['Carat weight', 'carat_weight'], ['Net weight', 'net_weight']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{pick(product, [key], '—')}</dd></div>)}</dl></div></main>;
}

function CartPage() {
  const { items, change, remove, count } = useCart();
  const navigate = useNavigate();
  return <main className="page"><p className="eyebrow">YOUR SELECTION</p><h1>Your <i>bag.</i> ({count} items)</h1>
    {!items.length ? <p className="notice">Your bag is empty. <Link to="/products">Explore designs</Link></p> : <div className="cart-layout"><div>{items.map(({ id, product, quantity }) => <div className="cart-row" key={id}><div>{imageOf(product) && <img src={imageOf(product)} alt=""/>}</div><section><b>{nameOf(product)}</b><small>{pick(product, ['design_no'], '')}</small><div className="quantity"><button onClick={() => change(id, -1)} aria-label="Decrease"><Minus size={14}/></button>{quantity}<button onClick={() => change(id, 1)} aria-label="Increase"><Plus size={14}/></button></div></section><button className="remove" onClick={() => remove(id)}>REMOVE</button></div>)}</div><aside className="summary"><h3>ORDER SUMMARY</h3><p>{count} items</p><p>Pricing and availability are confirmed by the store.</p><button className="button dark" onClick={() => navigate('/checkout')}>CONTINUE TO CHECKOUT</button></aside></div>}
  </main>;
}

function CheckoutPage() {
  const { items, clear } = useCart();
  const navigate = useNavigate();
  const [form, setForm] = useState({ customer_name: '', email: '', phone: '', address: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = e => setForm(old => ({ ...old, [e.target.name]: e.target.value }));
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const order = await placeOrder({ ...form, items: items.map(({ id, product, quantity }) => ({ product_id: id, design_no: String(pick(product, ['design_no'])), item_name: nameOf(product), photo: imageOf(product), quantity })) });
      clear(); navigate('/order-success', { state: { order } });
    } catch (err) { setError(err.response?.data?.detail || 'Could not place demo order. Please try again.'); }
    finally { setBusy(false); }
  };
  if (!items.length) return <main className="page"><p className="notice">Your bag is empty. <Link to="/products">Browse designs</Link></p></main>;
  return <main className="page"><p className="eyebrow">DEMO CHECKOUT · NO PAYMENT</p><h1>Complete your <i>details.</i></h1><form className="checkout" onSubmit={submit}>
    <label>Full name<input required name="customer_name" value={form.customer_name} onChange={update}/></label>
    <label>Email<input required type="email" name="email" value={form.email} onChange={update}/></label>
    <label>Phone<input required name="phone" value={form.phone} onChange={update}/></label>
    <label>Delivery address<textarea required minLength="8" name="address" value={form.address} onChange={update}/></label>
    {error && <p className="error">{String(error)}</p>}<button disabled={busy} className="button dark">{busy ? 'PLACING ORDER…' : 'PLACE DEMO ORDER'}</button>
    <p className="notice">This creates a local demo order. No payment is collected.</p>
  </form></main>;
}

function SuccessPage() {
  const locationState = window.history.state?.usr;
  const order = locationState?.order;
  return <main className="page success"><Check size={40}/><p className="eyebrow">THANK YOU</p><h1>Your request is with us.</h1><p>Your demo order was saved.</p>{order && <h3>Order reference: {order.order_number}</h3>}<Link to="/products">Continue exploring</Link></main>;
}

function App() {
  const [company, setCompany] = useState(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  useEffect(() => {
    getCompany().then(setCompany).catch(() => {});
    getCategories().then(setCategories).catch(() => {});
    getProducts().then(setProducts).catch(() => {});
  }, []);
  return <CartProvider><Header company={company}/><Routes>
    <Route path="/" element={<Home company={company} categories={categories} products={products}/>}/>
    <Route path="/products" element={<ProductsPage/>}/>
    <Route path="/product/:id" element={<ProductPage/>}/>
    <Route path="/cart" element={<CartPage/>}/>
    <Route path="/checkout" element={<CheckoutPage/>}/>
    <Route path="/order-success" element={<SuccessPage/>}/>
    <Route path="*" element={<main className="page"><h1>Page not found</h1><Link to="/">Return home</Link></main>}/>
  </Routes><footer className="footer"><b>{company?.company_name || 'RAJ LAXMI'}</b><span>{company?.company_address || ''}</span><span>{company?.company_contact_number || ''}</span><span>{company?.company_email || ''}</span><small>Catalogue powered by SocioLedger · Demo checkout only</small></footer></CartProvider>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter><App/></BrowserRouter></React.StrictMode>);
