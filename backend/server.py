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
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class LoginRequest(BaseModel):
    phone: str
    password: str

class SignupRequest(BaseModel):
    name: str
    phone: str
    password: str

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
        role="admin" if user_count == 0 else "member"
    )
    
    user_dict = user.model_dump()
    user_dict['password_hash'] = pwd_context.hash(request.password)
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
    transactions = await db.transactions.find({}, {"_id": 0}).sort("date", -1).limit(limit).to_list(limit)
    for trans in transactions:
        if isinstance(trans.get('date'), str):
            trans['date'] = datetime.fromisoformat(trans['date'])
        if isinstance(trans.get('created_at'), str):
            trans['created_at'] = datetime.fromisoformat(trans['created_at'])
    return transactions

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

@api_router.get("/dashboard/recent")
async def get_recent_transactions(current_user: User = Depends(get_current_user)):
    transactions = await db.transactions.find({}, {"_id": 0, "date": 1, "type": 1, "category": 1, "amount": 1, "description": 1, "payment_method": 1}).sort("date", -1).limit(10).to_list(10)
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