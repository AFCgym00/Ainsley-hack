"""Backend tests for Shaikh Family Portal - new ledger + AI Guardian features."""
import os
import time
import requests
import pytest
from datetime import datetime, timezone

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://expense-dashboard-185.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"

ADMIN_PHONE = "+919999900001"
ZAHEER_PHONE = "+919999900002"
MEMBER_PHONE = "+919999900003"
PASSWORD = "Test@123"


def _login(phone, password=PASSWORD):
    r = requests.post(f"{API}/auth/login", json={"phone": phone, "password": password}, timeout=15)
    assert r.status_code == 200, f"Login failed for {phone}: {r.status_code} {r.text}"
    return r.json()["token"], r.json()["user"]


@pytest.fixture(scope="module")
def admin_auth():
    token, user = _login(ADMIN_PHONE)
    return {"Authorization": f"Bearer {token}"}, user


@pytest.fixture(scope="module")
def zaheer_auth():
    token, user = _login(ZAHEER_PHONE)
    return {"Authorization": f"Bearer {token}"}, user


@pytest.fixture(scope="module")
def member_auth():
    token, user = _login(MEMBER_PHONE)
    return {"Authorization": f"Bearer {token}"}, user


# ===== Transaction CRUD =====
class TestTransactionCRUD:
    def test_create_transaction(self, admin_auth):
        headers, _ = admin_auth
        payload = {
            "type": "expense",
            "category": "food",
            "amount": 150.0,
            "description": "TEST_ledger entry",
            "date": datetime.now(timezone.utc).isoformat(),
            "payment_method": "cash"
        }
        r = requests.post(f"{API}/transactions", json=payload, headers=headers, timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["amount"] == 150.0
        assert data["category"] == "food"
        assert data["type"] == "expense"
        assert "id" in data
        pytest.admin_txn_id = data["id"]

    def test_update_transaction_admin(self, admin_auth):
        headers, _ = admin_auth
        payload = {
            "type": "expense",
            "category": "food",
            "amount": 200.0,
            "description": "TEST_ledger updated",
            "date": datetime.now(timezone.utc).isoformat(),
            "payment_method": "cash"
        }
        r = requests.put(f"{API}/transactions/{pytest.admin_txn_id}", json=payload, headers=headers, timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["amount"] == 200.0

    def test_member_cannot_edit_admin_txn(self, member_auth):
        headers, _ = member_auth
        payload = {
            "type": "expense",
            "category": "food",
            "amount": 999.0,
            "description": "TEST_hijack",
            "date": datetime.now(timezone.utc).isoformat(),
            "payment_method": "cash"
        }
        r = requests.put(f"{API}/transactions/{pytest.admin_txn_id}", json=payload, headers=headers, timeout=15)
        assert r.status_code == 403, f"Expected 403, got {r.status_code}: {r.text}"

    def test_delete_transaction(self, admin_auth):
        headers, _ = admin_auth
        r = requests.delete(f"{API}/transactions/{pytest.admin_txn_id}", headers=headers, timeout=15)
        assert r.status_code == 200, r.text
        # confirm deletion - update should 404
        r2 = requests.put(f"{API}/transactions/{pytest.admin_txn_id}", json={
            "type": "expense", "category": "food", "amount": 1, "description": "x",
            "date": datetime.now(timezone.utc).isoformat(), "payment_method": "cash"
        }, headers=headers, timeout=15)
        assert r2.status_code == 404


# ===== Ledger endpoint =====
class TestLedger:
    def test_ledger_admin_sees_all(self, admin_auth):
        headers, _ = admin_auth
        r = requests.get(f"{API}/transactions/ledger", headers=headers, timeout=15)
        assert r.status_code == 200, r.text
        rows = r.json()
        assert isinstance(rows, list)
        if rows:
            assert "user_name" in rows[0], f"user_name missing in {rows[0].keys()}"

    def test_ledger_member_sees_own_only(self, member_auth):
        headers, user = member_auth
        # create one for self
        requests.post(f"{API}/transactions", json={
            "type": "expense", "category": "food", "amount": 50,
            "description": "TEST_member own", "date": datetime.now(timezone.utc).isoformat(),
            "payment_method": "cash"
        }, headers=headers, timeout=15)
        r = requests.get(f"{API}/transactions/ledger", headers=headers, timeout=15)
        assert r.status_code == 200
        rows = r.json()
        for row in rows:
            assert row.get("user_id") == user["id"], f"Member saw other user's txn: {row}"

    def test_ledger_filter_type(self, admin_auth):
        headers, _ = admin_auth
        r = requests.get(f"{API}/transactions/ledger?type=income", headers=headers, timeout=15)
        assert r.status_code == 200
        for row in r.json():
            assert row["type"] == "income"

    def test_ledger_filter_category(self, admin_auth):
        headers, _ = admin_auth
        r = requests.get(f"{API}/transactions/ledger?category=food", headers=headers, timeout=15)
        assert r.status_code == 200
        for row in r.json():
            assert row["category"] == "food"

    def test_ledger_filter_payment(self, admin_auth):
        headers, _ = admin_auth
        r = requests.get(f"{API}/transactions/ledger?payment_method=cash", headers=headers, timeout=15)
        assert r.status_code == 200
        for row in r.json():
            assert row["payment_method"] == "cash"

    def test_ledger_filter_date(self, admin_auth):
        headers, _ = admin_auth
        start = "2020-01-01T00:00:00+00:00"
        end = "2030-01-01T00:00:00+00:00"
        r = requests.get(f"{API}/transactions/ledger?start_date={start}&end_date={end}", headers=headers, timeout=15)
        assert r.status_code == 200


# ===== AI Guardian =====
class TestAIGuardian:
    def _consume_stream(self, headers, message):
        r = requests.post(f"{API}/ai/guardian", json={"message": message}, headers=headers, timeout=60, stream=True)
        assert r.status_code == 200, r.text
        out = []
        for line in r.iter_lines(decode_unicode=True):
            if line and line.startswith("data: "):
                content = line[6:]
                if content == "[DONE]":
                    break
                out.append(content)
        return "".join(out)

    def test_guardian_admin(self, admin_auth):
        headers, _ = admin_auth
        text = self._consume_stream(headers, "Bhai kaisa hai")
        assert len(text) > 10, f"Empty response: {text!r}"
        assert "as an ai" not in text.lower(), "AI Guardian leaked AI disclaimer"
        # Should not have markdown headings like ##
        assert "##" not in text, "Response uses markdown heading style"

    def test_guardian_zaheer(self, zaheer_auth):
        headers, _ = zaheer_auth
        text = self._consume_stream(headers, "Assalamu Alaikum, kaise ho aap")
        assert len(text) > 10
        # Should warmly address as Zaheer Bhai per system prompt
        assert "zaheer" in text.lower(), f"Zaheer Bhai not addressed: {text[:200]}"


# ===== Regression =====
class TestRegression:
    def test_dashboard_stats(self, admin_auth):
        h, _ = admin_auth
        r = requests.get(f"{API}/dashboard/stats", headers=h, timeout=15)
        assert r.status_code == 200
        assert "total_income" in r.json()

    def test_dashboard_recent(self, admin_auth):
        h, _ = admin_auth
        r = requests.get(f"{API}/dashboard/recent", headers=h, timeout=15)
        assert r.status_code == 200

    def test_reports_summary(self, admin_auth):
        h, _ = admin_auth
        r = requests.get(f"{API}/reports/summary?period=monthly", headers=h, timeout=15)
        assert r.status_code == 200

    def test_reports_export_pdf(self, admin_auth):
        h, _ = admin_auth
        r = requests.get(f"{API}/reports/export/pdf", headers=h, timeout=30)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")

    def test_reports_export_excel(self, admin_auth):
        h, _ = admin_auth
        r = requests.get(f"{API}/reports/export/excel", headers=h, timeout=30)
        assert r.status_code == 200
        assert "spreadsheet" in r.headers.get("content-type", "")

    def test_settlements_admin(self, admin_auth):
        h, _ = admin_auth
        r = requests.get(f"{API}/settlements/calculate", headers=h, timeout=15)
        assert r.status_code == 200
        assert "balances" in r.json()

    def test_settlements_member_forbidden(self, member_auth):
        h, _ = member_auth
        r = requests.get(f"{API}/settlements/calculate", headers=h, timeout=15)
        assert r.status_code == 403
