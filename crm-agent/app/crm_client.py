from typing import Any
import httpx
import jwt as pyjwt

from app.config import get_settings


class AuthExpiredError(Exception):
    """Raised when the user's JWT is missing, malformed, or rejected with 401."""


class CrmApiError(Exception):
    """Raised for non-401 CRM API failures with a safe message for the LLM/client."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def extract_user_id(token: str) -> str:
    """Decode `sub` claim from JWT (verifies signature if JWT_SECRET is set).

    Note: crm-backend always performs authoritative JWT verification on every API call.
    """
    settings = get_settings()
    try:
        if settings.jwt_secret:
            payload = pyjwt.decode(token, settings.jwt_secret, algorithms=["HS256", "HS384", "HS512"])
        else:
            payload = pyjwt.decode(token, options={"verify_signature": False, "verify_exp": True})
    except pyjwt.ExpiredSignatureError as exc:
        raise AuthExpiredError("Session expired. Please log in again.") from exc
    except pyjwt.PyJWTError as exc:
        raise AuthExpiredError("Invalid authentication token.") from exc

    sub = payload.get("sub")
    if not sub:
        raise AuthExpiredError("Authentication token missing user subject.")
    return str(sub)


class CrmClient:
    """Async HTTP client that forwards the caller's Bearer JWT to crm-backend."""

    def __init__(self, base_url: str | None = None, timeout: float | None = None):
        settings = get_settings()
        self.base_url = (base_url or settings.crm_base_url).rstrip("/")
        self.timeout = timeout or settings.crm_timeout_seconds

    async def request(
        self,
        method: str,
        path: str,
        *,
        jwt: str,
        params: dict[str, Any] | None = None,
        json: dict[str, Any] | None = None,
        extra_headers: dict[str, str] | None = None,
    ) -> Any:
        headers = {"Authorization": f"Bearer {jwt}"}
        if extra_headers:
            headers.update(extra_headers)

        url = f"{self.base_url}{path}"
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            resp = await client.request(method, url, headers=headers, params=params, json=json)

        if resp.status_code == 401:
            raise AuthExpiredError("Session expired or unauthorized.")
        if resp.status_code == 403:
            raise CrmApiError(403, "PERMISSION_DENIED: You do not have permission for this action.")
        if resp.status_code == 404:
            detail = self._extract_error_message(resp)
            raise CrmApiError(404, f"NOT_FOUND: {detail}")
        if 400 <= resp.status_code < 500:
            detail = self._extract_error_message(resp)
            raise CrmApiError(resp.status_code, f"VALIDATION_ERROR: {detail}")
        if resp.status_code >= 500:
            detail = self._extract_error_message(resp)
            raise CrmApiError(resp.status_code, f"BACKEND_ERROR: {detail}")

        if resp.status_code == 204 or not resp.content:
            return {"success": True}
        return resp.json()

    @staticmethod
    def _extract_error_message(resp: httpx.Response) -> str:
        try:
            body = resp.json()
            if isinstance(body, dict):
                return str(body.get("message") or body.get("error") or body)
            return str(body)
        except Exception:
            return resp.text or f"HTTP {resp.status_code}"


crm_client = CrmClient()
