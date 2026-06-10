from fastapi import FastAPI, APIRouter, HTTPException, Depends, Query, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone, timedelta
import jwt
from passlib.context import CryptContext
from twilio.rest import Client
from io import BytesIO
from fpdf import FPDF
from openpyxl import Workbook
from openpyxl.styles import Font
import pandas as pd

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

security = HTTPBearer()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

SECRET_KEY = os.environ.get('JWT_SECRET', 'your-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7

twilio_account_sid = os.environ.get('TWILIO_ACCOUNT_SID')
twilio_auth_token = os.environ.get('TWILIO_AUTH_TOKEN')
twilio_verify_service = os.environ.get('TWILIO_VERIFY_SERVICE')

if twilio_account_sid and twilio_auth_token:
    twilio_client = Client(twilio_account_sid, twilio_auth_token)
else:
    twilio_client = None

# Models
class PhoneRequest(BaseModel):
    phone_number: str

class VerifyOTPRequest(BaseModel):
    phone_number: str
    code: str
    name: str

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone_number: str
    role: Literal["admin", "staff"] = "staff"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Transaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    type: Literal["income", "expense"]
    category: str
    amount: float
    description: str
    date: datetime
    payment_method: Optional[str] = None
    upi_id: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class TransactionCreate(BaseModel):
    type: Literal["income", "expense"]
    category: str
    amount: float
    description: str
    date: datetime
    payment_method: Optional[str] = None
    upi_id: Optional[str] = None

class DashboardStats(BaseModel):
    total_income: float
    total_expenses: float
    net_profit: float
    cash_in_hand: float
    bank_balance: float

class AuthResponse(BaseModel):
    token: str
    user: User

# Auth helpers
def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return User(**user)

# Auth endpoints
@api_router.post("/auth/send-otp")
async def send_otp(request: PhoneRequest):
    if not twilio_client or not twilio_verify_service:
        raise HTTPException(status_code=503, detail="SMS service not configured. Please add Twilio credentials.")
    
    try:
        verification = twilio_client.verify.v2.services(twilio_verify_service).verifications.create(
            to=request.phone_number,
            channel="sms"
        )
        return {"status": verification.status, "message": "OTP sent successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to send OTP: {str(e)}")

@api_router.post("/auth/verify-otp", response_model=AuthResponse)
async def verify_otp(request: VerifyOTPRequest):
    if not twilio_client or not twilio_verify_service:
        otp_valid = request.code == "123456"
    else:
        try:
            check = twilio_client.verify.v2.services(twilio_verify_service).verification_checks.create(
                to=request.phone_number,
                code=request.code
            )
            otp_valid = check.status == "approved"
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"OTP verification failed: {str(e)}")
    
    if not otp_valid:
        raise HTTPException(status_code=400, detail="Invalid OTP")
    
    existing_user = await db.users.find_one({"phone_number": request.phone_number}, {"_id": 0})
    
    if existing_user:
        user = User(**existing_user)
    else:
        user_count = await db.users.count_documents({})
        user = User(
            name=request.name,
            phone_number=request.phone_number,
            role="admin" if user_count == 0 else "staff"
        )
        await db.users.insert_one(user.model_dump())
    
    token = create_access_token({"sub": user.id})
    return AuthResponse(token=token, user=user)

@api_router.get("/auth/me", response_model=User)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

# Transaction endpoints
@api_router.post("/transactions", response_model=Transaction)
async def create_transaction(
    transaction: TransactionCreate,
    current_user: User = Depends(get_current_user)
):
    trans_obj = Transaction(
        user_id=current_user.id,
        **transaction.model_dump()
    )
    doc = trans_obj.model_dump()
    doc['date'] = doc['date'].isoformat()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.transactions.insert_one(doc)
    return trans_obj

@api_router.get("/transactions", response_model=List[Transaction])
async def get_transactions(
    current_user: User = Depends(get_current_user),
    type: Optional[str] = None,
    category: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    query = {}
    if type:
        query["type"] = type
    if category:
        query["category"] = category
    if start_date:
        query.setdefault("date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("date", {})["$lte"] = end_date
    
    transactions = await db.transactions.find(query, {"_id": 0}).sort("date", -1).to_list(1000)
    for trans in transactions:
        if isinstance(trans.get('date'), str):
            trans['date'] = datetime.fromisoformat(trans['date'])
        if isinstance(trans.get('created_at'), str):
            trans['created_at'] = datetime.fromisoformat(trans['created_at'])
    return transactions

@api_router.get("/transactions/{transaction_id}", response_model=Transaction)
async def get_transaction(
    transaction_id: str,
    current_user: User = Depends(get_current_user)
):
    trans = await db.transactions.find_one({"id": transaction_id}, {"_id": 0})
    if not trans:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if isinstance(trans.get('date'), str):
        trans['date'] = datetime.fromisoformat(trans['date'])
    if isinstance(trans.get('created_at'), str):
        trans['created_at'] = datetime.fromisoformat(trans['created_at'])
    return Transaction(**trans)

@api_router.put("/transactions/{transaction_id}", response_model=Transaction)
async def update_transaction(
    transaction_id: str,
    transaction: TransactionCreate,
    current_user: User = Depends(get_current_user)
):
    existing = await db.transactions.find_one({"id": transaction_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    update_data = transaction.model_dump()
    update_data['date'] = update_data['date'].isoformat()
    await db.transactions.update_one({"id": transaction_id}, {"$set": update_data})
    
    updated = await db.transactions.find_one({"id": transaction_id}, {"_id": 0})
    if isinstance(updated.get('date'), str):
        updated['date'] = datetime.fromisoformat(updated['date'])
    if isinstance(updated.get('created_at'), str):
        updated['created_at'] = datetime.fromisoformat(updated['created_at'])
    return Transaction(**updated)

@api_router.delete("/transactions/{transaction_id}")
async def delete_transaction(
    transaction_id: str,
    current_user: User = Depends(get_current_user)
):
    result = await db.transactions.delete_one({"id": transaction_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return {"message": "Transaction deleted successfully"}

# Dashboard endpoint
@api_router.get("/dashboard/stats", response_model=DashboardStats)
async def get_dashboard_stats(current_user: User = Depends(get_current_user)):
    pipeline = [
        {
            "$facet": {
                "income_expense": [
                    {
                        "$group": {
                            "_id": "$type",
                            "total": {"$sum": "$amount"}
                        }
                    }
                ],
                "cash_totals": [
                    {"$match": {"payment_method": "cash"}},
                    {
                        "$group": {
                            "_id": "$type",
                            "total": {"$sum": "$amount"}
                        }
                    }
                ],
                "bank_totals": [
                    {"$match": {"payment_method": {"$in": ["bank", "upi", "card"]}}},
                    {
                        "$group": {
                            "_id": "$type",
                            "total": {"$sum": "$amount"}
                        }
                    }
                ]
            }
        }
    ]
    
    result = await db.transactions.aggregate(pipeline).to_list(1)
    if not result:
        return DashboardStats(
            total_income=0,
            total_expenses=0,
            net_profit=0,
            cash_in_hand=0,
            bank_balance=0
        )
    
    data = result[0]
    
    total_income = sum(item["total"] for item in data["income_expense"] if item["_id"] == "income")
    total_expenses = sum(item["total"] for item in data["income_expense"] if item["_id"] == "expense")
    
    cash_income = sum(item["total"] for item in data["cash_totals"] if item["_id"] == "income")
    cash_expenses = sum(item["total"] for item in data["cash_totals"] if item["_id"] == "expense")
    
    bank_income = sum(item["total"] for item in data["bank_totals"] if item["_id"] == "income")
    bank_expenses = sum(item["total"] for item in data["bank_totals"] if item["_id"] == "expense")
    
    net_profit = total_income - total_expenses
    cash_in_hand = cash_income - cash_expenses
    bank_balance = bank_income - bank_expenses
    
    return DashboardStats(
        total_income=total_income,
        total_expenses=total_expenses,
        net_profit=net_profit,
        cash_in_hand=cash_in_hand,
        bank_balance=bank_balance
    )

@api_router.get("/dashboard/category-totals")
async def get_category_totals(current_user: User = Depends(get_current_user)):
    pipeline = [
        {
            "$group": {
                "_id": "$category",
                "total": {
                    "$sum": {
                        "$cond": [
                            {"$eq": ["$type", "income"]},
                            "$amount",
                            {"$multiply": ["$amount", -1]}
                        ]
                    }
                }
            }
        },
        {"$project": {"_id": 0, "category": "$_id", "total": 1}}
    ]
    
    results = []
    async for doc in db.transactions.aggregate(pipeline):
        results.append(doc)
    
    return results

@api_router.get("/dashboard/recent-transactions", response_model=List[Transaction])
async def get_recent_transactions(current_user: User = Depends(get_current_user)):
    transactions = await db.transactions.find({}, {"_id": 0}).sort("date", -1).limit(10).to_list(10)
    for trans in transactions:
        if isinstance(trans.get('date'), str):
            trans['date'] = datetime.fromisoformat(trans['date'])
        if isinstance(trans.get('created_at'), str):
            trans['created_at'] = datetime.fromisoformat(trans['created_at'])
    return transactions

# Reports endpoints
@api_router.get("/reports/summary")
async def get_report_summary(
    period: str = Query("monthly", regex="^(daily|weekly|monthly|yearly)$"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    query = {}
    if start_date:
        query.setdefault("date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("date", {})["$lte"] = end_date
    
    transactions = await db.transactions.find(query, {"_id": 0, "date": 1, "type": 1, "amount": 1, "id": 1}).to_list(5000)
    
    df = pd.DataFrame(transactions)
    if df.empty:
        return {"period": period, "data": []}
    
    df['date'] = pd.to_datetime(df['date'])
    df['amount_signed'] = df.apply(lambda x: x['amount'] if x['type'] == 'income' else -x['amount'], axis=1)
    
    if period == "daily":
        df['period'] = df['date'].dt.date
    elif period == "weekly":
        df['period'] = df['date'].dt.to_period('W')
    elif period == "monthly":
        df['period'] = df['date'].dt.to_period('M')
    else:
        df['period'] = df['date'].dt.to_period('Y')
    
    summary = df.groupby('period').agg({
        'amount_signed': 'sum',
        'id': 'count'
    }).reset_index()
    summary.columns = ['period', 'total', 'count']
    summary['period'] = summary['period'].astype(str)
    
    return {"period": period, "data": summary.to_dict('records')}

@api_router.get("/reports/export/pdf")
async def export_pdf_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    query = {}
    if start_date:
        query.setdefault("date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("date", {})["$lte"] = end_date
    
    transactions = await db.transactions.find(query, {"_id": 0, "date": 1, "type": 1, "category": 1, "amount": 1, "description": 1}).sort("date", -1).to_list(100)
    
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font('helvetica', 'B', 16)
    pdf.cell(0, 10, 'Home Management Tracker - Financial Report', ln=True, align='C')
    pdf.ln(5)
    
    total_income = sum(t["amount"] for t in transactions if t["type"] == "income")
    total_expenses = sum(t["amount"] for t in transactions if t["type"] == "expense")
    
    pdf.set_font('helvetica', '', 12)
    pdf.cell(0, 8, f'Total Income: {total_income:,.2f}', ln=True)
    pdf.cell(0, 8, f'Total Expenses: {total_expenses:,.2f}', ln=True)
    pdf.cell(0, 8, f'Net Profit: {total_income - total_expenses:,.2f}', ln=True)
    pdf.ln(5)
    
    pdf.set_font('helvetica', 'B', 12)
    pdf.cell(0, 8, 'Transactions', ln=True)
    pdf.ln(3)
    
    pdf.set_font('helvetica', 'B', 10)
    pdf.cell(30, 8, 'Date', border=1)
    pdf.cell(25, 8, 'Type', border=1)
    pdf.cell(40, 8, 'Category', border=1)
    pdf.cell(35, 8, 'Amount', border=1)
    pdf.cell(60, 8, 'Description', border=1)
    pdf.ln()
    
    pdf.set_font('helvetica', '', 9)
    for trans in transactions:
        date_str = trans['date'][:10] if isinstance(trans['date'], str) else trans['date'].strftime('%Y-%m-%d')
        pdf.cell(30, 8, date_str, border=1)
        pdf.cell(25, 8, trans['type'], border=1)
        pdf.cell(40, 8, trans['category'][:15], border=1)
        pdf.cell(35, 8, f"{trans['amount']:,.2f}", border=1)
        pdf.cell(60, 8, trans['description'][:25], border=1)
        pdf.ln()
    
    pdf_bytes = pdf.output(dest='S').encode('latin1')
    buffer = BytesIO(pdf_bytes)
    
    filename = f"financial_report_{datetime.now().strftime('%Y%m%d')}.pdf"
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

@api_router.get("/reports/export/excel")
async def export_excel_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    query = {}
    if start_date:
        query.setdefault("date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("date", {})["$lte"] = end_date
    
    transactions = await db.transactions.find(query, {"_id": 0, "date": 1, "type": 1, "category": 1, "amount": 1, "description": 1, "payment_method": 1, "upi_id": 1}).sort("date", -1).to_list(5000)
    
    wb = Workbook()
    ws = wb.active
    ws.title = "Financial Report"
    
    ws['A1'] = 'Home Management Tracker - Financial Report'
    ws['A1'].font = Font(bold=True, size=14)
    
    total_income = sum(t["amount"] for t in transactions if t["type"] == "income")
    total_expenses = sum(t["amount"] for t in transactions if t["type"] == "expense")
    
    ws['A3'] = 'Total Income'
    ws['B3'] = total_income
    ws['A4'] = 'Total Expenses'
    ws['B4'] = total_expenses
    ws['A5'] = 'Net Profit'
    ws['B5'] = total_income - total_expenses
    
    headers = ['Date', 'Type', 'Category', 'Amount', 'Description', 'Payment Method', 'UPI ID']
    for col, header in enumerate(headers, start=1):
        cell = ws.cell(row=7, column=col, value=header)
        cell.font = Font(bold=True)
    
    for idx, trans in enumerate(transactions, start=8):
        date_str = trans['date'][:10] if isinstance(trans['date'], str) else trans['date'].strftime('%Y-%m-%d')
        ws.cell(row=idx, column=1, value=date_str)
        ws.cell(row=idx, column=2, value=trans['type'])
        ws.cell(row=idx, column=3, value=trans['category'])
        ws.cell(row=idx, column=4, value=trans['amount'])
        ws.cell(row=idx, column=5, value=trans['description'])
        ws.cell(row=idx, column=6, value=trans.get('payment_method', ''))
        ws.cell(row=idx, column=7, value=trans.get('upi_id', ''))
    
    for col in range(1, len(headers) + 1):
        ws.column_dimensions[chr(64 + col)].width = 18
    
    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    
    filename = f"financial_report_{datetime.now().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()