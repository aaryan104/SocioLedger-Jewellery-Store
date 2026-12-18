# SocioLedger Jewellery Store

A full-stack jewellery storefront powered by the SocioLedger public catalogue APIs.

## Technology
- Frontend: React, Vite, JavaScript, React Router, Axios
- Backend: Python, FastAPI, HTTPX, Pydantic
- Database: SQLite and SQLAlchemy for demo orders

## Features
- Live company profile, category list and jewellery designs
- Product search, group filtering and product details
- Responsive storefront
- Browser-persisted shopping cart
- Demo checkout and order history backed by SQLite
- FastAPI interactive documentation at /docs

## Run locally

### Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. Backend: http://localhost:8000.

## Confirmed external API contracts
Postman screenshots supplied for this project confirm:
- Categories: POST /api/public/category/list/online; response data is an array with id, uuid and name.
- Company: GET /api/public/company/online; response data is a company object.
- Designs: POST /api/public/designs/list/online; visible fields include design_no, photo, icon_photo_url, weights, item_name and item_group_name.

The full designs response and exact POST bodies were not visible in the screenshots. Configure CATEGORY_API_BODY and DESIGNS_API_BODY in backend/.env using the exact bodies tested in Postman. Defaults are {}.

## Scope
The supplied APIs provide catalogue/company data. Orders are stored locally as demo orders. This application does not submit orders to SocioLedger or process real payments. Product prices are shown only when a price field is returned; otherwise the UI displays Price on request.
