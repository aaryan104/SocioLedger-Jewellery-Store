import json
from typing import Any
import httpx
from fastapi import HTTPException
from .config import settings

class SocioLedgerClient:
    def __init__(self):
        self.timeout = settings.api_timeout_seconds

    async def _request(self, url: str, method: str, body: str | None = None) -> Any:
        try:
            kwargs = {"json": json.loads(body or "{}")} if method.upper() == "POST" else {}
            async with httpx.AsyncClient(timeout=self.timeout, follow_redirects=True) as session:
                response = await session.request(method.upper(), url, headers={"Accept": "application/json"}, **kwargs)
                response.raise_for_status()
                return response.json()
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=500, detail="Invalid JSON in API request body configuration") from exc
        except httpx.TimeoutException as exc:
            raise HTTPException(status_code=504, detail="SocioLedger API timed out") from exc
        except httpx.HTTPStatusError as exc:
            raise HTTPException(status_code=502, detail=f"SocioLedger API returned HTTP {exc.response.status_code}") from exc
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(status_code=502, detail=f"Could not retrieve valid JSON from SocioLedger: {exc}") from exc

    @staticmethod
    def unwrap(payload: Any) -> Any:
        return payload.get("data") if isinstance(payload, dict) and "data" in payload else payload

    async def categories(self):
        data = self.unwrap(await self._request(settings.category_api_url, settings.category_api_method, settings.category_api_body))
        return data if isinstance(data, list) else []

    async def company(self):
        data = self.unwrap(await self._request(settings.company_api_url, settings.company_api_method))
        if isinstance(data, list):
            return data[0] if data else {}
        return data if isinstance(data, dict) else {}

    async def designs(self):
        data = self.unwrap(await self._request(settings.designs_api_url, settings.designs_api_method, settings.designs_api_body))
        return data if isinstance(data, list) else []

client = SocioLedgerClient()
