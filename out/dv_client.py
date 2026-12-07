"""Pembantu Web API Dataverse dev-spi-asdp.

Token dibaca dari cache MSAL PAC CLI di GNOME Keyring (milik pengguna), dipakai
dalam memori saja. Tidak menulis token ke file dan tidak mengirim ke layanan lain.
"""
from __future__ import annotations

import base64
import json
import time
import urllib.error
import urllib.parse
import urllib.request

import gi

gi.require_version("Secret", "1")
from gi.repository import Secret  # noqa: E402

ORG = "https://org231ce442.crm5.dynamics.com"
API = ORG + "/api/data/v9.2/"
SOLUTION = "SPIAuditWorkspace"
TENANT = "4d0f4d8e-0fbd-4380-a076-4b6b2a83ce42"


def _msal_cache() -> dict:
    service = Secret.Service.get_sync(
        Secret.ServiceFlags.LOAD_COLLECTIONS | Secret.ServiceFlags.OPEN_SESSION, None
    )
    for collection in service.get_collections():
        for item in collection.get_items():
            if dict(item.get_attributes()).get("CacheKind") == "MSAL_Token_Cache":
                value = item.retrieve_secret_sync()
                if value is not None:
                    return json.loads(base64.b64decode(value.get().decode()))
    raise RuntimeError("Cache MSAL Power Platform CLI tidak ditemukan di keyring")


class Dataverse:
    def __init__(self, org: str = ORG, solution: str | None = SOLUTION):
        self.org = org.rstrip("/")
        self.api = self.org + "/api/data/v9.2/"
        self.solution = solution
        self.cache = _msal_cache()
        self.client_id = next(iter(self.cache["AppMetadata"].values()))["client_id"]
        self._token = None
        self._expiry = 0

    def _select_token(self):
        if self._token and int(time.time()) < self._expiry - 120:
            return self._token
        now = int(time.time())
        for entry in self.cache["AccessToken"].values():
            expiry = int(entry.get("expires_on", 0))
            if self.org in entry.get("target", "") and expiry > now + 120:
                self._token = entry["secret"]
                self._expiry = expiry
                return self._token
        self._refresh()
        return self._token

    def _refresh(self):
        rt = next(iter(self.cache["RefreshToken"].values()))["secret"]
        scope = self.org + "//user_impersonation"
        data = urllib.parse.urlencode(
            {
                "client_id": self.client_id,
                "grant_type": "refresh_token",
                "refresh_token": rt,
                "scope": scope,
            }
        ).encode()
        req = urllib.request.Request(
            f"https://login.microsoftonline.com/{TENANT}/oauth2/v2.0/token",
            data=data,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.load(resp)
        self._token = payload["access_token"]
        self._expiry = int(time.time()) + int(payload.get("expires_in", 3600))

    def request(self, method: str, path: str, body=None, headers=None, ok=(200, 201, 204)):
        url = path if path.startswith("http") else self.api + path.lstrip("/")
        url = url.replace(" ", "%20").replace("'", "%27")
        hdr = {
            "Authorization": "Bearer " + self._select_token(),
            "Accept": "application/json",
            "OData-MaxVersion": "4.0",
            "OData-Version": "4.0",
        }
        if self.solution:
            hdr["MSCRM.SolutionUniqueName"] = self.solution
        if body is not None:
            hdr["Content-Type"] = "application/json; charset=utf-8"
        if headers:
            hdr.update(headers)
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(url, data=data, headers=hdr, method=method)
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                raw = resp.read().decode()
                return resp.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read().decode()
            try:
                parsed = json.loads(raw)
            except Exception:
                parsed = raw[:1000]
            return e.code, parsed

    def get(self, path, headers=None):
        return self.request("GET", path, headers=headers)

    def post(self, path, body, headers=None):
        return self.request("POST", path, body, headers)

    def patch(self, path, body, headers=None):
        return self.request("PATCH", path, body, headers)

    def delete(self, path, headers=None):
        return self.request("DELETE", path, headers=None)


def show(label, status, payload, maxlen=700):
    text = json.dumps(payload, ensure_ascii=False) if not isinstance(payload, str) else payload
    print(f"{label}: HTTP {status} {text[:maxlen]}")
    return status, payload
