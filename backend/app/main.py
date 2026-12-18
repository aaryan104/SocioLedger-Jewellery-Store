from contextlib import asynccontextmanager
from datetime import datetime, timezone
import hashlib
import hmac
import secrets
from uuid import uuid4
import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session
from .config import settings
from .database import Base, SessionLocal, engine, get_db
from .models import AdminUser, Order, OrderItem, SiteSetting
from .schemas import (
    AdminLoginIn,
    AdminUserCreateIn,
    AdminUserUpdateIn,
    OrderCreate,
    OrderStatusPatchIn,
    PaymentVerifyIn,
    SettingsUpdateIn,
)
from .socioledger import client

ROLE_DEFINITIONS: dict[str, dict] = {
    "super_admin": {
        "level": 5,
        "label": "Super Admin",
        "description": "Full authority: manages all 5 admin roles/users, storefront headings, home page images, pricing, and orders.",
        "permissions": ["cms", "homepage", "pricing", "orders", "users"],
    },
    "store_manager": {
        "level": 4,
        "label": "Store Manager",
        "description": "Manages storefront headings, home page images, gold rates/GST pricing, and customer orders.",
        "permissions": ["cms", "homepage", "pricing", "orders"],
    },
    "merchandising_lead": {
        "level": 3,
        "label": "Merchandising Lead",
        "description": "Manages storefront headings/texts and decides which SocioLedger designs and images appear on the Home Page.",
        "permissions": ["cms", "homepage"],
    },
    "order_manager": {
        "level": 2,
        "label": "Order Manager",
        "description": "Views and updates customer orders and payment statuses.",
        "permissions": ["orders"],
    },
    "viewer": {
        "level": 1,
        "label": "Audit Viewer",
        "description": "Lowest level read-only access to inspect storefront settings and orders.",
        "permissions": ["read_only"],
    },
}

DEFAULT_SITE_SETTINGS: dict[str, str] = {
    "announcement_text": "LIVE SOCIOLEDGER CATALOGUE",
    "brand_subtitle": "SOCIOLEDGER VAULT",
    "store_fallback_name": "SocioLedger Jewellery",
    "default_theme": "dark",
    "hero_badge": "SOCIOLEDGER LIVE VAULT",
    "hero_title_italic": "Fine Jewellery Collection.",
    "hero_subtitle": "Explore live designs directly from the SocioLedger vault — complete with verified gross, less, carat, and net weights.",
    "hero_primary_cta": "EXPLORE COLLECTION",
    "hero_secondary_cta": "FULL CATALOGUE",
    "hero_featured_design_id": "",
    "hero_image_source": "photo",
    "hero_image_override_url": "",
    "home_featured_design_ids": "",
    "home_show_bento": "true",
    "home_show_categories": "true",
    "showroom_address_label": "SHOWROOM ADDRESS",
    "showroom_phone_label": "DIRECT CONTACT",
    "showroom_email_label": "EMAIL",
    "showroom_status_label": "LIVE CHANNEL STATUS",
    "collection_eyebrow": "LIVE CATALOGUE",
    "collection_heading": "Curated",
    "collection_heading_italic": "Designs",
    "categories_eyebrow": "SOCIOLEDGER CATEGORIES",
    "products_eyebrow": "SOCIOLEDGER LIVE CATALOGUE",
    "products_heading": "Find your",
    "products_heading_italic": "forever piece.",
    "products_subtitle": "Filtered live from SocioLedger designs with full weight specifications and CAD (.3dm) files.",
    "product_inquiry_note": "Live specifications retrieved from SocioLedger. Contact the store for current gold rate valuation and custom sizing.",
    "checkout_eyebrow": "SECURE E-COMMERCE CHECKOUT",
    "checkout_heading": "Complete your",
    "checkout_heading_italic": "order.",
    "orders_eyebrow": "ORDER & PAYMENT HISTORY",
    "orders_heading": "Your",
    "orders_heading_italic": "orders.",
    "orders_subtitle": "Look up your orders and payment receipts by checkout email.",
    "footer_note": "Live catalogue powered by SocioLedger APIs",
    "gold_rate_per_gram": "0",
    "making_charge_percent": "0",
    "gst_percent": "3",
    "booking_token_amount": "5000",
}

HOMEPAGE_KEYS = {
    "hero_featured_design_id",
    "hero_image_source",
    "hero_image_override_url",
    "home_featured_design_ids",
    "home_show_bento",
    "home_show_categories",
}
PRICING_KEYS = {"gold_rate_per_gram", "making_charge_percent", "gst_percent", "booking_token_amount"}

def _hash_passcode(passcode: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", passcode.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return f"{salt}${digest}"

def _verify_passcode(passcode: str, stored_hash: str) -> bool:
    try:
        salt, expected = stored_hash.split("$", 1)
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac("sha256", passcode.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return hmac.compare_digest(digest, expected)

def _sign_admin_token(user: AdminUser) -> str:
    payload = f"{user.id}:{user.username}:{user.role}"
    sig = hmac.new(settings.admin_passcode.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}:{sig}"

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

def _seed_admin_users():
    db = SessionLocal()
    try:
        if db.query(AdminUser).count() > 0:
            return
        now = datetime.now(timezone.utc)
        seed = [
            ("superadmin", "Super Administrator", "super_admin", settings.admin_passcode),
            ("manager", "Store Manager", "store_manager", "manager123"),
            ("merchandiser", "Merchandising Lead", "merchandising_lead", "merch123"),
            ("orders", "Order Manager", "order_manager", "orders123"),
            ("viewer", "Audit Viewer", "viewer", "viewer123"),
        ]
        for username, display_name, role, passcode in seed:
            db.add(
                AdminUser(
                    username=username,
                    display_name=display_name,
                    role=role,
                    passcode_hash=_hash_passcode(passcode),
                    is_active=True,
                    created_at=now,
                    updated_at=now,
                )
            )
        db.commit()
    finally:
        db.close()

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_columns()
    _seed_admin_users()
    yield

app = FastAPI(
    title="SocioLedger Jewellery Store API",
    version="1.2.0",
    lifespan=lifespan,
    description="E-commerce backend integrating SocioLedger public catalogue APIs, 5-tier Admin RBAC CMS, and Payment Gateway.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def _serialize_admin(user: AdminUser) -> dict:
    role_meta = ROLE_DEFINITIONS.get(user.role, ROLE_DEFINITIONS["viewer"])
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role,
        "role_label": role_meta["label"],
        "level": role_meta["level"],
        "permissions": role_meta["permissions"],
        "is_active": user.is_active,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }

def _get_current_admin(
    x_admin_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AdminUser:
    if not x_admin_token:
        raise HTTPException(status_code=401, detail="Missing admin token")
    parts = x_admin_token.split(":")
    if len(parts) != 4:
        raise HTTPException(status_code=401, detail="Invalid admin token")
    uid_str, username, role, sig = parts
    payload = f"{uid_str}:{username}:{role}"
    expected_sig = hmac.new(settings.admin_passcode.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        raise HTTPException(status_code=401, detail="Invalid admin token signature")
    try:
        uid = int(uid_str)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid admin token") from exc
    user = db.get(AdminUser, uid)
    if not user or not user.is_active or user.username != username:
        raise HTTPException(status_code=401, detail="Admin account disabled or removed")
    return user

def _has_perm(user: AdminUser, perm: str) -> bool:
    perms = ROLE_DEFINITIONS.get(user.role, {}).get("permissions", [])
    return perm in perms

def _require_perm(user: AdminUser, *allowed_perms: str):
    if not any(_has_perm(user, p) for p in allowed_perms):
        raise HTTPException(
            status_code=403,
            detail=f"Role '{ROLE_DEFINITIONS.get(user.role, {}).get('label', user.role)}' does not have permission for this action.",
        )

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

@app.get("/api/admin/roles")
def get_roles():
    return {
        "data": [
            {"role": key, **meta}
            for key, meta in sorted(ROLE_DEFINITIONS.items(), key=lambda x: x[1]["level"], reverse=True)
        ]
    }

@app.post("/api/admin/login")
def admin_login(payload: AdminLoginIn, db: Session = Depends(get_db)):
    user = db.query(AdminUser).filter(AdminUser.username == payload.username.strip().lower()).first()
    if not user or not _verify_passcode(payload.passcode, user.passcode_hash):
        raise HTTPException(status_code=401, detail="Invalid username or passcode")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This admin account is disabled by Super Admin")
    return {"token": _sign_admin_token(user), "user": _serialize_admin(user)}

@app.get("/api/admin/me")
def admin_me(user: AdminUser = Depends(_get_current_admin)):
    return {"user": _serialize_admin(user)}

@app.put("/api/admin/settings")
def update_settings(
    payload: SettingsUpdateIn,
    db: Session = Depends(get_db),
    user: AdminUser = Depends(_get_current_admin),
):
    current = _merged_settings(db)
    now = datetime.now(timezone.utc)
    changed_keys = [k for k, v in payload.settings.items() if k in DEFAULT_SITE_SETTINGS and current.get(k) != str(v)]

    for k in changed_keys:
        if k in PRICING_KEYS:
            _require_perm(user, "pricing")
        elif k in HOMEPAGE_KEYS:
            _require_perm(user, "homepage", "cms")
        else:
            _require_perm(user, "cms")

    for k in changed_keys:
        v = str(payload.settings[k])
        row = db.get(SiteSetting, k)
        if row:
            row.value = v
            row.updated_at = now
        else:
            db.add(SiteSetting(key=k, value=v, updated_at=now))
    db.commit()
    return {"data": _merged_settings(db)}

@app.post("/api/admin/settings/reset")
def reset_settings(db: Session = Depends(get_db), user: AdminUser = Depends(_get_current_admin)):
    _require_perm(user, "pricing")
    _require_perm(user, "cms")
    db.query(SiteSetting).delete()
    db.commit()
    return {"data": dict(DEFAULT_SITE_SETTINGS)}

@app.get("/api/admin/orders")
def admin_list_orders(db: Session = Depends(get_db), user: AdminUser = Depends(_get_current_admin)):
    _require_perm(user, "orders", "read_only")
    orders = db.query(Order).order_by(Order.created_at.desc()).all()
    return {"data": [_serialize_order(o) for o in orders]}

@app.patch("/api/admin/orders/{order_id}")
def admin_update_order(
    order_id: int,
    payload: OrderStatusPatchIn,
    db: Session = Depends(get_db),
    user: AdminUser = Depends(_get_current_admin),
):
    _require_perm(user, "orders")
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

@app.get("/api/admin/users")
def admin_list_users(db: Session = Depends(get_db), user: AdminUser = Depends(_get_current_admin)):
    _require_perm(user, "users")
    users = db.query(AdminUser).all()
    users_sorted = sorted(
        users,
        key=lambda u: (ROLE_DEFINITIONS.get(u.role, {}).get("level", 0), -u.id),
        reverse=True,
    )
    return {"data": [_serialize_admin(u) for u in users_sorted]}

@app.post("/api/admin/users", status_code=201)
def admin_create_user(
    payload: AdminUserCreateIn,
    db: Session = Depends(get_db),
    user: AdminUser = Depends(_get_current_admin),
):
    _require_perm(user, "users")
    if payload.role not in ROLE_DEFINITIONS:
        raise HTTPException(status_code=400, detail="Invalid role")
    uname = payload.username.strip().lower()
    if db.query(AdminUser).filter(AdminUser.username == uname).first():
        raise HTTPException(status_code=409, detail="Username already exists")
    now = datetime.now(timezone.utc)
    created = AdminUser(
        username=uname,
        display_name=payload.display_name.strip(),
        role=payload.role,
        passcode_hash=_hash_passcode(payload.passcode),
        is_active=payload.is_active,
        created_at=now,
        updated_at=now,
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return {"data": _serialize_admin(created)}

@app.patch("/api/admin/users/{user_id}")
def admin_update_user(
    user_id: int,
    payload: AdminUserUpdateIn,
    db: Session = Depends(get_db),
    user: AdminUser = Depends(_get_current_admin),
):
    _require_perm(user, "users")
    target = db.get(AdminUser, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Admin user not found")
    if target.id == user.id and payload.is_active is False:
        raise HTTPException(status_code=400, detail="Super Admin cannot disable their own active account")
    if target.id == user.id and payload.role is not None and payload.role != "super_admin":
        raise HTTPException(status_code=400, detail="Super Admin cannot demote themselves")
    if payload.role is not None:
        if payload.role not in ROLE_DEFINITIONS:
            raise HTTPException(status_code=400, detail="Invalid role")
        target.role = payload.role
    if payload.display_name is not None:
        target.display_name = payload.display_name.strip()
    if payload.passcode is not None:
        target.passcode_hash = _hash_passcode(payload.passcode)
    if payload.is_active is not None:
        target.is_active = payload.is_active
    target.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(target)
    return {"data": _serialize_admin(target)}

@app.delete("/api/admin/users/{user_id}")
def admin_delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    user: AdminUser = Depends(_get_current_admin),
):
    _require_perm(user, "users")
    if user_id == user.id:
        raise HTTPException(status_code=400, detail="Super Admin cannot delete their own account")
    target = db.get(AdminUser, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Admin user not found")
    db.delete(target)
    db.commit()
    return {"deleted": True, "id": user_id}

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
