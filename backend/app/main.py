from contextlib import asynccontextmanager
from datetime import datetime, timezone
import hashlib
import hmac
from uuid import uuid4
import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session
from .config import settings
from .database import Base, engine, get_db
from .models import Order, OrderItem, SiteSetting
from .schemas import AdminLoginIn, OrderCreate, OrderStatusPatchIn, PaymentVerifyIn, SettingsUpdateIn
from .socioledger import client

DEFAULT_SITE_SETTINGS: dict[str, str] = {
    "announcement_text": "LIVE SOCIOLEDGER CATALOGUE",
    "brand_subtitle": "SOCIOLEDGER VAULT",
    "hero_badge": "SOCIOLEDGER LIVE VAULT",
    "hero_title_italic": "Crafted in 3D precision.",
    "hero_subtitle": "Explore live designs directly from the SocioLedger vault — complete with verified gross, less, carat, and net weights plus 3D CAD assets.",
    "hero_primary_cta": "EXPLORE COLLECTION",
    "hero_secondary_cta": "FULL CATALOGUE",
    "collection_eyebrow": "LIVE CATALOGUE",
    "collection_heading": "Curated",
    "collection_heading_italic": "Designs",
    "products_eyebrow": "SOCIOLEDGER LIVE CATALOGUE",
    "products_heading": "Find your",
    "products_heading_italic": "forever piece.",
    "products_subtitle": "Filtered live from SocioLedger designs with full weight specifications and 3D CAD (.3dm) support.",
    "footer_note": "Live catalogue powered by SocioLedger APIs",
    "gold_rate_per_gram": "0",
    "making_charge_percent": "0",
    "gst_percent": "3",
    "booking_token_amount": "5000",
}

def _ensure_columns():
    if not settings.database_url.startswith("sqlite"):
        return
    migrations = {
        "orders": [
            ("subtotal_amount", "FLOAT DEFAULT 0"),
            ("gst_amount", "FLOAT DEFAULT 0"),
            ("payment_method", "VARCHAR(40) DEFAULT 'upi'"),
            ("payment_status", "VARCHAR(32) DEFAULT 'pending'"),
            ("payment_id", "VARCHAR(120) DEFAULT ''"),
            ("gateway_order_id", "VARCHAR(120) DEFAULT ''"),
        ],
        "order_items": [
            ("net_weight", "VARCHAR(40) DEFAULT ''"),
            ("unit_price", "FLOAT DEFAULT 0"),
        ],
    }
    with engine.begin() as conn:
        for table, columns in migrations.items():
            existing = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
            for col_name, col_def in columns:
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_columns()
    yield

app = FastAPI(
    title="SocioLedger Jewellery Store API",
    version="1.1.0",
    lifespan=lifespan,
    description="E-commerce backend integrating SocioLedger public catalogue APIs, Admin CMS, and Payment Gateway.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def _admin_token() -> str:
    return hmac.new(settings.admin_passcode.encode("utf-8"), b"socioledger-admin-v1", hashlib.sha256).hexdigest()

def _require_admin(x_admin_token: str | None = Header(default=None)):
    if not x_admin_token or not hmac.compare_digest(x_admin_token, _admin_token()):
        raise HTTPException(status_code=401, detail="Invalid or missing admin token")

def _merged_settings(db: Session) -> dict[str, str]:
    merged = dict(DEFAULT_SITE_SETTINGS)
    for row in db.query(SiteSetting).all():
        merged[row.key] = row.value
    return merged

def _serialize_order(o: Order) -> dict:
    return {
        "id": o.id,
        "order_number": o.order_number,
        "customer_name": o.customer_name,
        "email": o.email,
        "phone": o.phone,
        "address": o.address,
        "status": o.status,
        "total_items": o.total_items,
        "subtotal_amount": round(o.subtotal_amount or 0, 2),
        "gst_amount": round(o.gst_amount or 0, 2),
        "total_amount": round(o.total_amount or 0, 2),
        "payment_method": o.payment_method,
        "payment_status": o.payment_status,
        "payment_id": o.payment_id,
        "gateway_order_id": o.gateway_order_id,
        "created_at": o.created_at.isoformat(),
        "items": [
            {
                "product_id": i.product_id,
                "design_no": i.design_no,
                "item_name": i.item_name,
                "photo": i.photo,
                "net_weight": i.net_weight,
                "unit_price": round(i.unit_price or 0, 2),
                "quantity": i.quantity,
            }
            for i in o.items
        ],
    }

def _safe_float(val, default: float = 0.0) -> float:
    try:
        return float(val)
    except (TypeError, ValueError):
        return default

def _compute_order_totals(payload: OrderCreate, site_cfg: dict[str, str], live_designs: list) -> tuple[float, float, float, list[float]]:
    by_id = {}
    for row in live_designs:
        if isinstance(row, dict):
            for key in ("id", "uuid", "design_no"):
                if row.get(key) is not None:
                    by_id[str(row[key])] = row

    gold_rate = max(0.0, _safe_float(site_cfg.get("gold_rate_per_gram"), 0.0))
    making_pct = max(0.0, _safe_float(site_cfg.get("making_charge_percent"), 0.0))
    gst_pct = max(0.0, _safe_float(site_cfg.get("gst_percent"), 3.0))
    booking_token = max(0.0, _safe_float(site_cfg.get("booking_token_amount"), 5000.0))

    unit_prices: list[float] = []
    subtotal = 0.0
    for item in payload.items:
        live = by_id.get(item.product_id) or by_id.get(item.design_no) or {}
        live_price = next(
            (_safe_float(live.get(k), 0.0) for k in ("selling_price", "sale_price", "price", "mrp", "amount") if live.get(k) is not None),
            0.0,
        )
        unit_price = live_price
        if unit_price <= 0 and gold_rate > 0:
            net_wt = _safe_float(live.get("net_weight") or item.net_weight, 0.0)
            unit_price = round(net_wt * gold_rate * (1.0 + making_pct / 100.0), 2)
        unit_prices.append(unit_price)
        subtotal += unit_price * item.quantity

    if subtotal <= 0 and booking_token > 0:
        subtotal = booking_token

    gst = round(subtotal * (gst_pct / 100.0), 2)
    total = round(subtotal + gst, 2)
    return round(subtotal, 2), gst, total, unit_prices

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "socioledger-jewellery-api"}

@app.get("/api/categories")
async def categories():
    return {"data": await client.categories()}

@app.get("/api/company")
async def company():
    return {"data": await client.company()}

@app.get("/api/products")
async def products(q: str = Query(default="", max_length=100), category: str = "", group: str = ""):
    rows = await client.designs()
    def value(row, *keys):
        return next((str(row[k]) for k in keys if row.get(k) is not None), "")
    q_norm = q.strip().lower()
    cat_norm = category.strip().lower()
    group_norm = group.strip().lower()
    filtered = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        searchable = " ".join(
            str(row[k])
            for k in ("design_no", "item_name", "item_group_name", "name", "category_name")
            if row.get(k) is not None
        ).lower()
        if q_norm and q_norm not in searchable:
            continue
        if cat_norm and cat_norm not in searchable:
            continue
        if group_norm and group_norm not in value(row, "item_group_name", "category_name", "group_name").lower():
            continue
        filtered.append(row)
    return {"data": filtered, "total": len(filtered)}

@app.get("/api/products/{product_id}")
async def product_detail(product_id: str):
    for row in await client.designs():
        if isinstance(row, dict) and product_id in {str(row.get("id", "")), str(row.get("design_no", ""))}:
            return {"data": row}
    raise HTTPException(status_code=404, detail="Design not found")

@app.get("/api/settings")
def get_settings(db: Session = Depends(get_db)):
    return {"data": _merged_settings(db), "defaults": DEFAULT_SITE_SETTINGS}

@app.post("/api/admin/login")
def admin_login(payload: AdminLoginIn):
    if not hmac.compare_digest(payload.passcode, settings.admin_passcode):
        raise HTTPException(status_code=401, detail="Invalid admin passcode")
    return {"token": _admin_token()}

@app.put("/api/admin/settings")
def update_settings(
    payload: SettingsUpdateIn,
    db: Session = Depends(get_db),
    _: None = Depends(_require_admin),
):
    now = datetime.now(timezone.utc)
    for k, v in payload.settings.items():
        if k not in DEFAULT_SITE_SETTINGS:
            continue
        row = db.get(SiteSetting, k)
        if row:
            row.value = str(v)
            row.updated_at = now
        else:
            db.add(SiteSetting(key=k, value=str(v), updated_at=now))
    db.commit()
    return {"data": _merged_settings(db)}

@app.post("/api/admin/settings/reset")
def reset_settings(db: Session = Depends(get_db), _: None = Depends(_require_admin)):
    db.query(SiteSetting).delete()
    db.commit()
    return {"data": dict(DEFAULT_SITE_SETTINGS)}

@app.get("/api/admin/orders")
def admin_list_orders(db: Session = Depends(get_db), _: None = Depends(_require_admin)):
    orders = db.query(Order).order_by(Order.created_at.desc()).all()
    return {"data": [_serialize_order(o) for o in orders]}

@app.patch("/api/admin/orders/{order_id}")
def admin_update_order(
    order_id: int,
    payload: OrderStatusPatchIn,
    db: Session = Depends(get_db),
    _: None = Depends(_require_admin),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if payload.status is not None:
        order.status = payload.status
    if payload.payment_status is not None:
        order.payment_status = payload.payment_status
    db.commit()
    db.refresh(order)
    return {"data": _serialize_order(order)}

@app.post("/api/payments/create-session", status_code=201)
async def create_payment_session(payload: OrderCreate, db: Session = Depends(get_db)):
    site_cfg = _merged_settings(db)
    live_designs = await client.designs()
    subtotal, gst, total, unit_prices = _compute_order_totals(payload, site_cfg, live_designs)

    order_number = f"SL-{uuid4().hex[:10].upper()}"
    is_cod = payload.payment_method.lower() == "cod"
    gateway_mode = "cod" if is_cod else ("razorpay" if settings.razorpay_key_id and settings.razorpay_key_secret else "sandbox")
    gateway_order_id = f"order_{uuid4().hex[:14]}"

    if gateway_mode == "razorpay":
        amount_paise = max(100, int(round(total * 100)))
        async with httpx.AsyncClient(timeout=15) as http:
            resp = await http.post(
                "https://api.razorpay.com/v1/orders",
                auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
                json={"amount": amount_paise, "currency": "INR", "receipt": order_number},
            )
            if resp.status_code >= 400:
                raise HTTPException(status_code=502, detail="Could not initialize Razorpay order")
            gateway_order_id = resp.json().get("id", gateway_order_id)

    order = Order(
        order_number=order_number,
        customer_name=payload.customer_name,
        email=payload.email,
        phone=payload.phone,
        address=payload.address,
        total_items=sum(item.quantity for item in payload.items),
        subtotal_amount=subtotal,
        gst_amount=gst,
        total_amount=total,
        payment_method=payload.payment_method,
        payment_status="cod_pending" if is_cod else "pending",
        gateway_order_id=gateway_order_id,
        status="Confirmed (Cash on Delivery)" if is_cod else "Awaiting payment",
    )
    for item, unit_price in zip(payload.items, unit_prices):
        order.items.append(
            OrderItem(
                product_id=item.product_id,
                design_no=item.design_no,
                item_name=item.item_name,
                photo=item.photo,
                net_weight=item.net_weight,
                unit_price=unit_price,
                quantity=item.quantity,
            )
        )
    db.add(order)
    db.commit()
    db.refresh(order)

    return {
        "order": _serialize_order(order),
        "gateway": {
            "mode": gateway_mode,
            "key_id": settings.razorpay_key_id if gateway_mode == "razorpay" else "",
            "gateway_order_id": gateway_order_id,
            "currency": "INR",
            "amount": total,
        },
    }

@app.post("/api/payments/verify")
def verify_payment(payload: PaymentVerifyIn, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.order_number == payload.order_number).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if settings.razorpay_key_id and settings.razorpay_key_secret and payload.razorpay_signature:
        expected = hmac.new(
            settings.razorpay_key_secret.encode("utf-8"),
            f"{order.gateway_order_id}|{payload.payment_id}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(expected, payload.razorpay_signature):
            order.payment_status = "failed"
            order.status = "Payment verification failed"
            db.commit()
            raise HTTPException(status_code=400, detail="Invalid payment signature")

    if payload.status == "failed":
        order.payment_status = "failed"
        order.status = "Payment failed"
    elif order.payment_method.lower() == "cod":
        order.payment_status = "cod_pending"
        order.payment_id = payload.payment_id or f"COD-{uuid4().hex[:8].upper()}"
        order.status = "Confirmed (Cash on Delivery)"
    else:
        order.payment_status = "paid"
        order.payment_id = payload.payment_id or f"pay_{uuid4().hex[:14]}"
        order.status = "Confirmed & Paid"

    db.commit()
    db.refresh(order)
    return {"order": _serialize_order(order)}

@app.post("/api/orders", status_code=201)
def create_order(payload: OrderCreate, db: Session = Depends(get_db)):
    order = Order(
        order_number=f"SL-{uuid4().hex[:10].upper()}",
        customer_name=payload.customer_name,
        email=payload.email,
        phone=payload.phone,
        address=payload.address,
        total_items=sum(item.quantity for item in payload.items),
        total_amount=0,
        payment_method=payload.payment_method,
        payment_status="pending",
        status="Order placed",
    )
    for item in payload.items:
        order.items.append(
            OrderItem(
                product_id=item.product_id,
                design_no=item.design_no,
                item_name=item.item_name,
                photo=item.photo,
                net_weight=item.net_weight,
                unit_price=item.unit_price,
                quantity=item.quantity,
            )
        )
    db.add(order)
    db.commit()
    db.refresh(order)
    return _serialize_order(order)

@app.get("/api/orders")
def list_orders(email: str = Query(min_length=5, max_length=160), db: Session = Depends(get_db)):
    orders = db.query(Order).filter(Order.email == email).order_by(Order.created_at.desc()).all()
    return {"data": [_serialize_order(o) for o in orders]}
