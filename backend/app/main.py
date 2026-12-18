from contextlib import asynccontextmanager
from uuid import uuid4
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from .config import settings
from .database import Base, engine, get_db
from .models import Order, OrderItem
from .schemas import OrderCreate
from .socioledger import client

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield

app = FastAPI(title="SocioLedger Jewellery Store API", version="1.0.0", lifespan=lifespan,
              description="E-commerce backend integrating SocioLedger public catalogue APIs.")
app.add_middleware(CORSMiddleware, allow_origins=[settings.frontend_origin, "http://127.0.0.1:5173"],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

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

@app.post("/api/orders", status_code=201)
async def create_order(payload: OrderCreate, db: Session = Depends(get_db)):
    order = Order(order_number=f"SL-{uuid4().hex[:10].upper()}", customer_name=payload.customer_name,
                  email=payload.email, phone=payload.phone, address=payload.address,
                  total_items=sum(item.quantity for item in payload.items), total_amount=0)
    for item in payload.items:
        order.items.append(OrderItem(product_id=item.product_id, design_no=item.design_no,
                                     item_name=item.item_name, photo=item.photo, quantity=item.quantity))
    db.add(order)
    db.commit()
    db.refresh(order)
    return {"id": order.id, "order_number": order.order_number, "customer_name": order.customer_name,
            "email": order.email, "phone": order.phone, "address": order.address,
            "status": order.status, "total_items": order.total_items,
            "created_at": order.created_at.isoformat(),
            "items": [{"product_id": i.product_id, "design_no": i.design_no, "item_name": i.item_name,
                       "photo": i.photo, "quantity": i.quantity} for i in order.items]}

@app.get("/api/orders")
async def list_orders(email: str = Query(min_length=5, max_length=160), db: Session = Depends(get_db)):
    orders = db.query(Order).filter(Order.email == email).order_by(Order.created_at.desc()).all()
    return {"data": [{"id": o.id, "order_number": o.order_number, "customer_name": o.customer_name,
                      "email": o.email, "phone": o.phone, "address": o.address,
                      "status": o.status, "total_items": o.total_items,
                      "created_at": o.created_at.isoformat(),
                      "items": [{"product_id": i.product_id, "design_no": i.design_no,
                                 "item_name": i.item_name, "photo": i.photo, "quantity": i.quantity} for i in o.items]}
                     for o in orders]}
