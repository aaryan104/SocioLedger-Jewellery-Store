# FastAPI backend

## Local setup
```bash
python -m venv .venv
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

Interactive API documentation: http://localhost:8000/docs

## External API integration
The Postman screenshots confirm these methods:
- Category list: POST
- Company profile: GET
- Designs list: POST

The category response wraps a list in data. The company response wraps an object in data. The visible design response includes design number, photo URL, item name/group and weight attributes.

The screenshots do not show the full designs response or POST bodies. Configure CATEGORY_API_BODY and DESIGNS_API_BODY in .env with the exact JSON request bodies from Postman. The defaults are empty JSON objects.

## Local demo orders
The provided APIs cover company/catalogue data only. POST /api/orders creates a local demo order in SQLite. It does not submit an order to SocioLedger or process a payment.
