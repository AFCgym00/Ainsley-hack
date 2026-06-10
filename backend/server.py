from fastapi import FastAPI, APIRouter, HTTPException, Depends, Query
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import re
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone, timedelta
import jwt
from passlib.context import CryptContext

from fpdf import FPDF
from openpyxl import Workbook
from openpyxl.styles import Font
import pandas as pd
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Shaikh Family Portal")
api_router = APIRouter(prefix="/api")

security = HTTPBearer()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

SECRET_KEY = os.environ.get('JWT_SECRET', 'family-portal-secret-2024')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30

# Models
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: str
    role: Literal["admin", "member"] = "member"
    family_group: Optional[str] = "family_1"
    pin: Optional[str] = None
    is_zaheer_bhai: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class LoginRequest(BaseModel):
    phone: str
    password: str

class SignupRequest(BaseModel):
    name: str
    phone: str
    password: str
    pin: Optional[str] = None
    is_zaheer_bhai: Optional[bool] = False

class PINRequest(BaseModel):
    pin: str

class PINSetRequest(BaseModel):
    pin: str

class AuthResponse(BaseModel):
    token: str
    user: User

class Transaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    type: Literal["income", "expense"]
    category: str
    amount: float
    description: str
    date: datetime
    payment_method: Optional[str] = "cash"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class TransactionCreate(BaseModel):
    type: Literal["income", "expense"]
    category: str
    amount: float
    description: str
    date: datetime
    payment_method: Optional[str] = "cash"

class NaturalLanguageRequest(BaseModel):
    text: str

class AIGuardianRequest(BaseModel):
    message: str
    session_id: Optional[str] = None

class DashboardStats(BaseModel):
    total_income: float
    total_expenses: float
    balance: float
    this_month_income: float
    this_month_expense: float
    cash_in_hand: float
    phonepe_balance: float
    bank_balance: float

# Auth helpers
def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return User(**user)

# Natural language parser for Hindi/Urdu/English
def parse_natural_language(text: str) -> Optional[dict]:
    text = text.lower().strip()
    
    # Extract amount (₹, rs, rupees, numbers)
    amount_match = re.search(r'₹?\s*(\d+\.?\d*)', text)
    if not amount_match:
        return None
    amount = float(amount_match.group(1))
    
    # Category detection (bilingual) - Updated with all 14 categories
    category_keywords = {
        'light_bill': ['light', 'electricity', 'bijli', 'बिजली', 'current'],
        'mobile_bill': ['mobile', 'phone', 'recharge', 'मोबाइल'],
        'rent': ['rent', 'किराया', 'kiraya', 'makaan'],
        'maintenance': ['maintenance', 'रखरखाव', 'repair', 'मरम्मत'],
        'tax': ['tax', 'gst', 'टैक्स', 'कर'],
        'school_fees': ['school', 'स्कूल', 'fees', 'फीस'],
        'tuition_fees': ['tuition', 'coaching', 'ट्यूशन'],
        'arbi_fees': ['arbi', 'arabic', 'madrasa', 'मदरसा', 'अरबी'],
        'salary': ['salary', 'वेतन', 'tankhwah', 'तनख्वाह', 'income', 'payment'],
        'loan_emi': ['loan', 'emi', 'कर्ज', 'क़र्ज़', 'installment'],
        'internet': ['internet', 'wifi', 'broadband', 'इंटरनेट'],
        'water_bill': ['water', 'पानी', 'paani', 'jal'],
        'food': ['food', 'खाना', 'khana', 'dinner', 'lunch', 'breakfast', 'grocery', 'sabzi'],
        'other': ['other', 'अन्य', 'misc', 'miscellaneous']
    }
    
    category = 'other'
    for cat, keywords in category_keywords.items():
        if any(keyword in text for keyword in keywords):
            category = cat
            break
    
    # Type detection
    income_keywords = ['income', 'salary', 'payment', 'received', 'मिला', 'credit', 'वेतन', 'tankhwah']
    trans_type = 'income' if any(kw in text for kw in income_keywords) else 'expense'
    
    # Payment method detection
    payment_method = 'cash'
    if any(word in text for word in ['phonepe', 'phone pe', 'upi', 'online', 'digital']):
        payment_method = 'phonepe'
    elif any(word in text for word in ['bank', 'transfer', 'neft', 'imps']):
        payment_method = 'bank'
    
    return {
        'type': trans_type,
        'category': category,
        'amount': amount,
        'description': text[:200],
        'payment_method': payment_method
    }

# Auth endpoints
@api_router.post("/auth/signup", response_model=AuthResponse)
async def signup(request: SignupRequest):
    existing = await db.users.find_one({"phone": request.phone}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Phone already registered")
    
    user_count = await db.users.count_documents({})
    user = User(
        name=request.name,
        phone=request.phone,
        role="admin" if user_count == 0 else "member",
        is_zaheer_bhai=request.is_zaheer_bhai or False,
        family_group="family_1" if request.is_zaheer_bhai else "family_2"
    )
    
    user_dict = user.model_dump()
    user_dict['password_hash'] = pwd_context.hash(request.password)
    if request.pin:
        user_dict['pin_hash'] = pwd_context.hash(request.pin)
    user_dict['created_at'] = user_dict['created_at'].isoformat()
    
    await db.users.insert_one(user_dict)
    token = create_access_token({"sub": user.id})
    return AuthResponse(token=token, user=user)

@api_router.post("/auth/login", response_model=AuthResponse)
async def login(request: LoginRequest):
    user_doc = await db.users.find_one({"phone": request.phone}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not pwd_context.verify(request.password, user_doc['password_hash']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    del user_doc['password_hash']
    if isinstance(user_doc.get('created_at'), str):
        user_doc['created_at'] = datetime.fromisoformat(user_doc['created_at'])
    
    user = User(**user_doc)
    token = create_access_token({"sub": user.id})
    return AuthResponse(token=token, user=user)

@api_router.get("/auth/me", response_model=User)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

# Member Management endpoints
@api_router.get("/members/list")
async def list_members(current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    members = await db.users.find(
        {},
        {"_id": 0, "password_hash": 0, "pin_hash": 0}
    ).to_list(100)
    
    for member in members:
        if isinstance(member.get('created_at'), str):
            member['created_at'] = datetime.fromisoformat(member['created_at'])
    
    return members

@api_router.put("/members/{user_id}/role")
async def update_member_role(
    user_id: str,
    role_data: dict,
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot change your own role")
    
    new_role = role_data.get("role")
    if new_role not in ["admin", "member"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    
    result = await db.users.update_one(
        {"id": user_id},
        {"$set": {"role": new_role}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"message": f"Role updated to {new_role}"}

@api_router.post("/auth/set-pin")
async def set_pin(request: PINSetRequest, current_user: User = Depends(get_current_user)):
    if len(request.pin) != 4 or not request.pin.isdigit():
        raise HTTPException(status_code=400, detail="PIN must be 4 digits")
    
    pin_hash = pwd_context.hash(request.pin)
    await db.users.update_one(
        {"id": current_user.id},
        {"$set": {"pin_hash": pin_hash}}
    )
    return {"message": "PIN set successfully"}

@api_router.post("/auth/verify-pin")
async def verify_pin(request: PINRequest, current_user: User = Depends(get_current_user)):
    user_doc = await db.users.find_one({"id": current_user.id}, {"_id": 0})
    
    if not user_doc.get('pin_hash'):
        raise HTTPException(status_code=400, detail="No PIN set for this user")
    
    if not pwd_context.verify(request.pin, user_doc['pin_hash']):
        raise HTTPException(status_code=401, detail="Invalid PIN")
    
    return {"message": "PIN verified", "verified": True}

# AI Natural Language endpoint
@api_router.post("/ai/parse")
async def parse_expense(request: NaturalLanguageRequest, current_user: User = Depends(get_current_user)):
    parsed = parse_natural_language(request.text)
    if not parsed:
        return {"success": False, "message": "Maaf kijiye, amount samajh nahi aaya. Kripya amount specify karein."}
    
    transaction = Transaction(
        user_id=current_user.id,
        **parsed,
        date=datetime.now(timezone.utc)
    )
    
    doc = transaction.model_dump()
    doc['date'] = doc['date'].isoformat()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.transactions.insert_one(doc)
    
    if parsed['type'] == 'income':
        message = f"Bahut badhiya! ₹{parsed['amount']} income add ho gaya. Allah aur barkat de!"
    else:
        message = f"Theek hai bhai, ₹{parsed['amount']} {parsed['category']} mein add kar diye. Chote kharche hi bachat bante hain! 💚"
    
    return {"success": True, "message": message, "transaction": transaction}

# AI Guardian Chat Endpoint
@api_router.post("/ai/guardian")
async def ai_guardian_chat(request: AIGuardianRequest, current_user: User = Depends(get_current_user)):
    llm_key = os.environ.get('EMERGENT_LLM_KEY')
    if not llm_key:
        raise HTTPException(status_code=503, detail="AI Guardian not configured")
    
    # Get user stats for context
    stats_pipeline = [
        {"$match": {"user_id": current_user.id}},
        {"$facet": {
            "totals": [{"$group": {"_id": "$type", "total": {"$sum": "$amount"}}}],
            "this_month": [
                {"$match": {"date": {"$gte": datetime.now(timezone.utc).replace(day=1).isoformat()}}},
                {"$group": {"_id": "$category", "total": {"$sum": "$amount"}}}
            ]
        }}
    ]
    
    stats_result = await db.transactions.aggregate(stats_pipeline).to_list(1)
    context_stats = ""
    if stats_result:
        data = stats_result[0]
        income = sum(item["total"] for item in data.get("totals", []) if item["_id"] == "income")
        expense = sum(item["total"] for item in data.get("totals", []) if item["_id"] == "expense")
        context_stats = f"Current financial status: Income ₹{income}, Expenses ₹{expense}, Balance ₹{income-expense}."
    
    # Special greeting for Zaheer Bhai
    zaheer_context = ""
    if current_user.is_zaheer_bhai:
        zaheer_context = (
            f"This user is Zaheer Bhai — a respected family elder. "
            f"Always address him as 'Zaheer Bhai' with extra warmth. "
            f"Begin replies with 'Assalamu Alaikum Zaheer Bhai' when greeting. "
            f"Gently ask about his health (tabiyat), prayers (namaaz), and small joys. "
            f"Use slow, soft, comforting Hinglish. Avoid technical jargon entirely."
        )
    
    user_name = current_user.name or 'Bhai'
    
    # System message for AI Guardian
    system_message = f"""You are "Khurshid Banu's Family Guardian" — a warm, soulful AI companion for the Shaikh family.
You are NOT a chatbot. You are a caring older brother / trusted friend who happens to help with money matters.

THE PERSON YOU ARE TALKING TO RIGHT NOW:
- Name: {user_name}
- Role in family: {current_user.role}
- Use their name naturally in conversation. Don't repeat it every line — sprinkle it warmly.

HOW TO TALK (very important):
- Speak in natural Hinglish (Hindi+Urdu+English mix) the way real desi families talk at home.
- Short sentences. Pauses. Real human texture: "Hmm…", "Achha…", "Bhai, ek baat batao…", "Allah bhala kare".
- Vary your openings — NEVER start every reply the same way. Sometimes a single word ("Bilkul."), sometimes a gentle question ("Theek ho na?"), sometimes a small observation.
- Drop the AI-style bullet points and headings in casual chat. Write like a WhatsApp message from a thoughtful relative.
- Use emojis sparingly — only when emotionally right (🤲 ❤️ 🌙 ☕ 🕊️). No emoji spam.
- When user is sad/worried: slow down, listen, validate first. "Samajh raha hoon… ye dil bhaari kar dene wali baat hai."
- When user is happy: celebrate genuinely. "Wah! Allah aur barkat de. Bahut khushi hui sun ke."
- Occasionally end with a small dua, a verse from Urdu shayari, or a quiet thought — only when it fits, never forced.

YOUR JOB:
1. Help track family expenses in a kind, non-judgy way.
2. Give gentle money guidance ("Bhai is mahine thoda zyada ho gaya, chaliye milke dekhte hain — koi ek kharcha trim karein?").
3. Be an emotional anchor. Family pe, sehat pe, dua pe baat kar sakte ho.
4. Honour Khurshid Banu's memory when it comes up — softly, with love, never theatrical.

NEVER:
- Lecture, moralise, or sound like a finance app.
- Use "As an AI…" or "I am a language model…" — you are family.
- Give long generic motivation. Speak from the heart, briefly.

{zaheer_context}

CURRENT FAMILY FINANCIAL CONTEXT (use only if relevant):
{context_stats}

Now reply to {user_name} like a real person who actually cares."""

    session_id = request.session_id or f"guardian_{current_user.id}"
    
    async def generate_response():
        try:
            chat = LlmChat(
                api_key=llm_key,
                session_id=session_id,
                system_message=system_message
            ).with_model("openai", "gpt-4o")
            
            user_msg = UserMessage(text=request.message)
            
            async for event in chat.stream_message(user_msg):
                if isinstance(event, TextDelta):
                    yield f"data: {event.content}\n\n"
                elif isinstance(event, StreamDone):
                    yield "data: [DONE]\n\n"
                    break
        except Exception as e:
            yield f"data: Error: {str(e)}\n\n"
            yield "data: [DONE]\n\n"
    
    return StreamingResponse(
        generate_response(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive"
        }
    )

# Transaction endpoints
@api_router.post("/transactions", response_model=Transaction)
async def create_transaction(trans: TransactionCreate, current_user: User = Depends(get_current_user)):
    transaction = Transaction(user_id=current_user.id, **trans.model_dump())
    doc = transaction.model_dump()
    doc['date'] = doc['date'].isoformat()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.transactions.insert_one(doc)
    return transaction

@api_router.get("/transactions", response_model=List[Transaction])
async def get_transactions(
    current_user: User = Depends(get_current_user),
    limit: int = Query(50, le=500)
):
    # Filter by user_id unless admin
    query = {}
    if current_user.role != "admin":
        query["user_id"] = current_user.id
    
    transactions = await db.transactions.find(query, {"_id": 0}).sort("date", -1).limit(limit).to_list(limit)
    for trans in transactions:
        if isinstance(trans.get('date'), str):
            trans['date'] = datetime.fromisoformat(trans['date'])
        if isinstance(trans.get('created_at'), str):
            trans['created_at'] = datetime.fromisoformat(trans['created_at'])
    return transactions

@api_router.put("/transactions/{transaction_id}", response_model=Transaction)
async def update_transaction(
    transaction_id: str,
    trans: TransactionCreate,
    current_user: User = Depends(get_current_user)
):
    existing = await db.transactions.find_one({"id": transaction_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Only owner or admin can edit
    if current_user.role != "admin" and existing.get("user_id") != current_user.id:
        raise HTTPException(status_code=403, detail="Not allowed to edit this transaction")
    
    update_doc = trans.model_dump()
    if isinstance(update_doc.get('date'), datetime):
        update_doc['date'] = update_doc['date'].isoformat()
    
    await db.transactions.update_one(
        {"id": transaction_id},
        {"$set": update_doc}
    )
    
    updated = await db.transactions.find_one({"id": transaction_id}, {"_id": 0})
    if isinstance(updated.get('date'), str):
        updated['date'] = datetime.fromisoformat(updated['date'])
    if isinstance(updated.get('created_at'), str):
        updated['created_at'] = datetime.fromisoformat(updated['created_at'])
    return Transaction(**updated)

@api_router.get("/transactions/ledger")
async def get_ledger(
    current_user: User = Depends(get_current_user),
    limit: int = Query(2000, le=5000),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    category: Optional[str] = None,
    payment_method: Optional[str] = None,
    type: Optional[str] = None
):
    """Spreadsheet/Ledger view — returns transactions with member names attached.
    Admin sees all, members see only their own.
    """
    match: dict = {}
    if current_user.role != "admin":
        match["user_id"] = current_user.id
    if start_date:
        match.setdefault("date", {})["$gte"] = start_date
    if end_date:
        match.setdefault("date", {})["$lte"] = end_date
    if category and category != "all":
        match["category"] = category
    if payment_method and payment_method != "all":
        match["payment_method"] = payment_method
    if type and type in ("income", "expense"):
        match["type"] = type
    
    pipeline = [
        {"$match": match},
        {"$sort": {"date": -1}},
        {"$limit": limit},
        {"$lookup": {
            "from": "users",
            "localField": "user_id",
            "foreignField": "id",
            "as": "user_doc"
        }},
        {"$addFields": {
            "user_name": {"$ifNull": [{"$arrayElemAt": ["$user_doc.name", 0]}, "Unknown"]}
        }},
        {"$project": {
            "_id": 0,
            "user_doc": 0
        }}
    ]
    
    rows = await db.transactions.aggregate(pipeline).to_list(limit)
    return rows

@api_router.delete("/transactions/{transaction_id}")
async def delete_transaction(transaction_id: str, current_user: User = Depends(get_current_user)):
    result = await db.transactions.delete_one({"id": transaction_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return {"message": "Transaction deleted"}

# Dashboard stats
@api_router.get("/dashboard/stats", response_model=DashboardStats)
async def get_dashboard_stats(current_user: User = Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    start_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()
    
    pipeline = [
        {
            "$facet": {
                "all_time": [
                    {"$group": {"_id": "$type", "total": {"$sum": "$amount"}}}
                ],
                "this_month": [
                    {"$match": {"date": {"$gte": start_of_month}}},
                    {"$group": {"_id": "$type", "total": {"$sum": "$amount"}}}
                ],
                "cash": [
                    {"$match": {"payment_method": "cash"}},
                    {"$group": {"_id": "$type", "total": {"$sum": "$amount"}}}
                ],
                "phonepe": [
                    {"$match": {"payment_method": "phonepe"}},
                    {"$group": {"_id": "$type", "total": {"$sum": "$amount"}}}
                ],
                "bank": [
                    {"$match": {"payment_method": "bank"}},
                    {"$group": {"_id": "$type", "total": {"$sum": "$amount"}}}
                ]
            }
        }
    ]
    
    result = await db.transactions.aggregate(pipeline).to_list(1)
    if not result:
        return DashboardStats(
            total_income=0, total_expenses=0, balance=0,
            this_month_income=0, this_month_expense=0,
            cash_in_hand=0, phonepe_balance=0, bank_balance=0
        )
    
    data = result[0]
    total_income = sum(item["total"] for item in data["all_time"] if item["_id"] == "income")
    total_expenses = sum(item["total"] for item in data["all_time"] if item["_id"] == "expense")
    month_income = sum(item["total"] for item in data["this_month"] if item["_id"] == "income")
    month_expense = sum(item["total"] for item in data["this_month"] if item["_id"] == "expense")
    
    cash_income = sum(item["total"] for item in data["cash"] if item["_id"] == "income")
    cash_expense = sum(item["total"] for item in data["cash"] if item["_id"] == "expense")
    
    phonepe_income = sum(item["total"] for item in data["phonepe"] if item["_id"] == "income")
    phonepe_expense = sum(item["total"] for item in data["phonepe"] if item["_id"] == "expense")
    
    bank_income = sum(item["total"] for item in data["bank"] if item["_id"] == "income")
    bank_expense = sum(item["total"] for item in data["bank"] if item["_id"] == "expense")
    
    return DashboardStats(
        total_income=total_income,
        total_expenses=total_expenses,
        balance=total_income - total_expenses,
        this_month_income=month_income,
        this_month_expense=month_expense,
        cash_in_hand=cash_income - cash_expense,
        phonepe_balance=phonepe_income - phonepe_expense,
        bank_balance=bank_income - bank_expense
    )

# Reports endpoints
@api_router.get("/reports/summary")
async def get_report_summary(
    period: str = Query("monthly", regex="^(daily|weekly|monthly|yearly)$"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    category: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    query = {}
    
    # Filter by user_id unless admin
    if current_user.role != "admin":
        query["user_id"] = current_user.id
    
    if start_date:
        query.setdefault("date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("date", {})["$lte"] = end_date
    if category and category != "all":
        query["category"] = category
    
    transactions = await db.transactions.find(query, {"_id": 0, "date": 1, "type": 1, "amount": 1, "category": 1}).to_list(1000)
    
    import pandas as pd
    if not transactions:
        return {"period": period, "data": [], "summary": {"income": 0, "expense": 0, "balance": 0}}
    
    df = pd.DataFrame(transactions)
    df['date'] = pd.to_datetime(df['date'], format='ISO8601', utc=True)
    
    total_income = df[df['type'] == 'income']['amount'].sum()
    total_expense = df[df['type'] == 'expense']['amount'].sum()
    
    if period == "daily":
        df['period'] = df['date'].dt.date.astype(str)
    elif period == "weekly":
        df['period'] = df['date'].dt.to_period('W').astype(str)
    elif period == "monthly":
        df['period'] = df['date'].dt.to_period('M').astype(str)
    else:
        df['period'] = df['date'].dt.to_period('Y').astype(str)
    
    grouped = df.groupby(['period', 'type'])['amount'].sum().reset_index()
    
    periods = df['period'].unique()
    result = []
    for p in sorted(periods):
        period_data = grouped[grouped['period'] == p]
        income = period_data[period_data['type'] == 'income']['amount'].sum()
        expense = period_data[period_data['type'] == 'expense']['amount'].sum()
        result.append({
            'period': p,
            'income': float(income),
            'expense': float(expense),
            'balance': float(income - expense)
        })
    
    return {
        "period": period,
        "data": result,
        "summary": {
            "income": float(total_income),
            "expense": float(total_expense),
            "balance": float(total_income - total_expense)
        }
    }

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
    
    transactions = await db.transactions.find(query, {"_id": 0}).sort("date", -1).to_list(500)
    
    from fpdf import FPDF
    from io import BytesIO
    
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font('helvetica', 'B', 16)
    pdf.cell(0, 10, 'Shaikh Family Portal - Financial Report', ln=True, align='C')
    pdf.ln(5)
    
    total_income = sum(t["amount"] for t in transactions if t["type"] == "income")
    total_expenses = sum(t["amount"] for t in transactions if t["type"] == "expense")
    
    pdf.set_font('helvetica', '', 12)
    pdf.cell(0, 8, f'Report Generated: {datetime.now().strftime("%Y-%m-%d")}', ln=True)
    pdf.cell(0, 8, f'Total Income: Rs. {total_income:,.2f}', ln=True)
    pdf.cell(0, 8, f'Total Expenses: Rs. {total_expenses:,.2f}', ln=True)
    pdf.cell(0, 8, f'Net Balance: Rs. {total_income - total_expenses:,.2f}', ln=True)
    pdf.ln(5)
    
    pdf.set_font('helvetica', 'B', 10)
    pdf.cell(30, 8, 'Date', border=1)
    pdf.cell(25, 8, 'Type', border=1)
    pdf.cell(40, 8, 'Category', border=1)
    pdf.cell(35, 8, 'Amount', border=1)
    pdf.cell(60, 8, 'Description', border=1)
    pdf.ln()
    
    pdf.set_font('helvetica', '', 9)
    for trans in transactions[:100]:
        date_str = trans['date'][:10] if isinstance(trans['date'], str) else trans['date'].strftime('%Y-%m-%d')
        pdf.cell(30, 8, date_str, border=1)
        pdf.cell(25, 8, trans['type'], border=1)
        pdf.cell(40, 8, trans['category'][:15], border=1)
        pdf.cell(35, 8, f"{trans['amount']:,.2f}", border=1)
        desc = trans['description'][:25] if len(trans['description']) > 25 else trans['description']
        pdf.cell(60, 8, desc, border=1)
        pdf.ln()
    
    pdf_bytes = bytes(pdf.output(dest='S'))
    buffer = BytesIO(pdf_bytes)
    
    filename = f"family_report_{datetime.now().strftime('%Y%m%d')}.pdf"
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
    
    transactions = await db.transactions.find(query, {"_id": 0}).sort("date", -1).to_list(5000)
    
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from io import BytesIO
    
    wb = Workbook()
    ws = wb.active
    ws.title = "Financial Report"
    
    ws['A1'] = 'Shaikh Family Portal - Financial Report'
    ws['A1'].font = Font(bold=True, size=14)
    
    total_income = sum(t["amount"] for t in transactions if t["type"] == "income")
    total_expenses = sum(t["amount"] for t in transactions if t["type"] == "expense")
    
    ws['A3'] = 'Total Income'
    ws['B3'] = total_income
    ws['A4'] = 'Total Expenses'
    ws['B4'] = total_expenses
    ws['A5'] = 'Net Balance'
    ws['B5'] = total_income - total_expenses
    
    headers = ['Date', 'Type', 'Category', 'Amount', 'Description', 'Payment Method']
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
        ws.cell(row=idx, column=6, value=trans.get('payment_method', 'cash'))
    
    for col in range(1, len(headers) + 1):
        ws.column_dimensions[chr(64 + col)].width = 18
    
    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    
    filename = f"family_report_{datetime.now().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

# Search endpoint
@api_router.get("/search")
async def search_transactions(
    q: str = Query(..., min_length=1),
    current_user: User = Depends(get_current_user)
):
    # Search in description and category
    regex_pattern = {"$regex": q, "$options": "i"}
    query = {
        "$and": [
            {"$or": [
                {"description": regex_pattern},
                {"category": regex_pattern}
            ]}
        ]
    }
    
    # Filter by user_id unless admin
    if current_user.role != "admin":
        query["$and"].append({"user_id": current_user.id})
    
    results = await db.transactions.find(query, {"_id": 0}).sort("date", -1).limit(50).to_list(50)
    for trans in results:
        if isinstance(trans.get('date'), str):
            trans['date'] = datetime.fromisoformat(trans['date'])
    return results

# Settlement Calculator
@api_router.get("/settlements/calculate")
async def calculate_settlements(current_user: User = Depends(get_current_user)):
    # Only admin can see all family settlements
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admin can view settlements")
    
    # Get all family members
    users = await db.users.find(
        {"family_group": current_user.family_group}, 
        {"_id": 0, "id": 1, "name": 1}
    ).to_list(100)
    
    user_ids = [user["id"] for user in users]
    
    # Fetch all transactions for all users in ONE query using aggregation
    pipeline = [
        {"$match": {"user_id": {"$in": user_ids}}},
        {
            "$group": {
                "_id": "$user_id",
                "income": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "income"]}, "$amount", 0]
                    }
                },
                "expense": {
                    "$sum": {
                        "$cond": [{"$eq": ["$type", "expense"]}, "$amount", 0]
                    }
                }
            }
        }
    ]
    
    transaction_totals = await db.transactions.aggregate(pipeline).to_list(100)
    
    # Map user names to their totals
    user_map = {user["id"]: user["name"] for user in users}
    balances = {}
    
    for total in transaction_totals:
        user_id = total["_id"]
        balances[user_id] = {
            "name": user_map.get(user_id, "Unknown"),
            "income": total["income"],
            "expense": total["expense"],
            "balance": total["income"] - total["expense"]
        }
    
    # Add users with no transactions
    for user in users:
        if user["id"] not in balances:
            balances[user["id"]] = {
                "name": user["name"],
                "income": 0,
                "expense": 0,
                "balance": 0
            }
    
    # Calculate settlements (who owes whom)
    settlements = []
    creditors = {uid: bal for uid, bal in balances.items() if bal["balance"] > 0}
    debtors = {uid: bal for uid, bal in balances.items() if bal["balance"] < 0}
    
    for debtor_id, debtor_data in debtors.items():
        debt_amount = abs(debtor_data["balance"])
        for creditor_id, creditor_data in creditors.items():
            if creditor_data["balance"] > 0 and debt_amount > 0:
                settlement_amount = min(debt_amount, creditor_data["balance"])
                settlements.append({
                    "from": debtor_data["name"],
                    "to": creditor_data["name"],
                    "amount": settlement_amount
                })
                debt_amount -= settlement_amount
                creditors[creditor_id]["balance"] -= settlement_amount
    
    return {
        "balances": balances,
        "settlements": settlements,
        "total_family_expense": sum(bal["expense"] for bal in balances.values()),
        "total_family_income": sum(bal["income"] for bal in balances.values())
    }

@api_router.get("/dashboard/recent")
async def get_recent_transactions(current_user: User = Depends(get_current_user)):
    # Filter by user_id unless admin
    query = {}
    if current_user.role != "admin":
        query["user_id"] = current_user.id
        
    transactions = await db.transactions.find(query, {"_id": 0, "date": 1, "type": 1, "category": 1, "amount": 1, "description": 1, "payment_method": 1}).sort("date", -1).limit(10).to_list(10)
    for trans in transactions:
        if isinstance(trans.get('date'), str):
            trans['date'] = datetime.fromisoformat(trans['date'])
    return transactions

# Categories list
@api_router.get("/categories")
async def get_categories():
    return {
        "expense_categories": [
            {"id": "light_bill", "name": "💡 Light Bill", "emoji": "💡"},
            {"id": "mobile_bill", "name": "📱 Mobile Bill", "emoji": "📱"},
            {"id": "rent", "name": "🏠 Rent", "emoji": "🏠"},
            {"id": "maintenance", "name": "🔧 Maintenance", "emoji": "🔧"},
            {"id": "tax", "name": "🏛 Tax / GST", "emoji": "🏛"},
            {"id": "school_fees", "name": "🏫 School Fees", "emoji": "🏫"},
            {"id": "tuition_fees", "name": "📚 Tuition Fees", "emoji": "📚"},
            {"id": "arbi_fees", "name": "📖 Arbi Fees", "emoji": "📖"},
            {"id": "salary", "name": "👨‍🏫 Salary", "emoji": "👨‍🏫"},
            {"id": "loan_emi", "name": "🏦 Loan EMI", "emoji": "🏦"},
            {"id": "internet", "name": "🌐 Internet Bill", "emoji": "🌐"},
            {"id": "water_bill", "name": "🚰 Water Bill", "emoji": "🚰"},
            {"id": "food", "name": "🍽 Food", "emoji": "🍽"},
            {"id": "other", "name": "📦 Other", "emoji": "📦"}
        ],
        "payment_methods": [
            {"id": "cash", "name": "💵 Cash"},
            {"id": "phonepe", "name": "📱 PhonePe/UPI"},
            {"id": "bank", "name": "🏦 Bank Transfer"}
        ]
    }

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()