import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Send, TrendingUp, TrendingDown, Heart } from 'lucide-react';
import { toast } from 'sonner';
import VoiceInput from '../components/VoiceInput';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CATEGORY_DISPLAY = {
  'light_bill': '💡 Light Bill',
  'mobile_bill': '📱 Mobile Bill',
  'rent': '🏠 Rent',
  'maintenance': '🔧 Maintenance',
  'tax': '🏛 Tax/GST',
  'school_fees': '🏫 School Fees',
  'tuition_fees': '📚 Tuition Fees',
  'arbi_fees': '📖 Arbi Fees',
  'salary': '👨‍🏫 Salary',
  'loan_emi': '🏦 Loan EMI',
  'internet': '🌐 Internet',
  'water_bill': '🚰 Water Bill',
  'food': '🍽 Food',
  'other': '📦 Other'
};

const DashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [statsRes, recentRes] = await Promise.all([
        axios.get(`${API}/dashboard/stats`),
        axios.get(`${API}/dashboard/recent`)
      ]);
      setStats(statsRes.data);
      setRecent(recentRes.data);
    } catch (error) {
      toast.error('Failed to load data');
    }
  };

  const handleChatSubmit = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const userMessage = chatInput;
    setChatInput('');
    setChatHistory(prev => [...prev, { type: 'user', text: userMessage }]);
    setLoading(true);

    try {
      const res = await axios.post(`${API}/ai/parse`, { text: userMessage });
      setChatHistory(prev => [...prev, { type: 'ai', text: res.data.message, success: res.data.success }]);
      if (res.data.success) {
        fetchData();
      }
    } catch (error) {
      setChatHistory(prev => [...prev, { type: 'ai', text: 'Sorry, there was an error. Please try again.', success: false }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-20" data-testid="dashboard-page">
      {/* Memorial Section */}
      <Card className="p-8 text-center border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-pink-50">
        <div className="flex flex-col items-center">
          <Heart className="w-12 h-12 text-purple-600 mb-3" />
          <h2 className="text-2xl font-bold text-purple-900 mb-2">🕊 In Loving Memory 🕊</h2>
          <p className="text-lg text-purple-800 font-semibold">Khurshid</p>
          <p className="text-purple-700 mt-2 italic">"Forever in our hearts, guiding us with love"</p>
          <p className="text-sm text-purple-600 mt-3">This portal honors your legacy through our family's journey</p>
        </div>
      </Card>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-6 bg-gradient-to-br from-green-50 to-emerald-50 border-green-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-green-700 font-medium">Total Income</p>
              <p className="text-3xl font-bold text-green-900">₹{stats?.total_income?.toFixed(0) || '0'}</p>
              <p className="text-xs text-green-600 mt-1">This Month: ₹{stats?.this_month_income?.toFixed(0) || '0'}</p>
            </div>
            <TrendingUp className="w-10 h-10 text-green-600" />
          </div>
        </Card>

        <Card className="p-6 bg-gradient-to-br from-red-50 to-rose-50 border-red-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-red-700 font-medium">Total Expenses</p>
              <p className="text-3xl font-bold text-red-900">₹{stats?.total_expenses?.toFixed(0) || '0'}</p>
              <p className="text-xs text-red-600 mt-1">This Month: ₹{stats?.this_month_expense?.toFixed(0) || '0'}</p>
            </div>
            <TrendingDown className="w-10 h-10 text-red-600" />
          </div>
        </Card>

        <Card className="p-6 bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-blue-700 font-medium">Net Balance</p>
              <p className="text-3xl font-bold text-blue-900">₹{stats?.balance?.toFixed(0) || '0'}</p>
            </div>
            <Heart className="w-10 h-10 text-blue-600" />
          </div>
        </Card>

        <Card className="p-6 bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200">
          <div>
            <p className="text-xs text-purple-700 font-medium mb-2">Payment Balances</p>
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-purple-600">💵 Cash:</span>
                <span className="font-semibold">₹{stats?.cash_in_hand?.toFixed(0) || '0'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-purple-600">📱 PhonePe:</span>
                <span className="font-semibold">₹{stats?.phonepe_balance?.toFixed(0) || '0'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-purple-600">🏦 Bank:</span>
                <span className="font-semibold">₹{stats?.bank_balance?.toFixed(0) || '0'}</span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* AI Chat Section */}
      <Card className="p-6 bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200">
        <h3 className="text-xl font-bold text-indigo-900 mb-4">🤖 AI Assistant - Just Tell Me!</h3>
        <p className="text-indigo-700 mb-4">Type naturally: "200 rupees sabzi li" or "₹5000 salary mili"</p>
        
        <div className="space-y-3 mb-4 max-h-64 overflow-y-auto" data-testid="chat-history">
          {chatHistory.map((msg, idx) => (
            <div key={idx} className={`p-3 rounded-lg ${
              msg.type === 'user' 
                ? 'bg-indigo-100 ml-8 text-right' 
                : msg.success 
                  ? 'bg-green-100 mr-8'
                  : 'bg-red-100 mr-8'
            }`}>
              <p className="text-sm font-medium">{msg.type === 'user' ? 'You' : 'AI'}</p>
              <p>{msg.text}</p>
            </div>
          ))}
        </div>

        <form onSubmit={handleChatSubmit} className="flex gap-2">
          <VoiceInput
            onTranscript={(text) => setChatInput(text)}
            onFinal={(text) => setChatInput(text)}
          />
          <Input
            data-testid="chat-input"
            placeholder="Bas boliye 🎙️ ya likhiye... (e.g., 500 ki grocery li)"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            disabled={loading}
            className="flex-1"
          />
          <Button data-testid="chat-submit" type="submit" disabled={loading}>
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </Card>

      {/* Recent Transactions */}
      <Card className="p-6">
        <h3 className="text-xl font-bold mb-4">Recent Activity</h3>
        <div className="space-y-2" data-testid="recent-transactions">
          {recent.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No transactions yet. Start by chatting with AI!</p>
          ) : (
            recent.map((trans, idx) => (
              <div key={idx} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-medium">{trans.description}</p>
                  <p className="text-sm text-gray-600">
                    {CATEGORY_DISPLAY[trans.category] || trans.category} • {new Date(trans.date).toLocaleDateString()}
                  </p>
                </div>
                <p className={`text-lg font-bold ${
                  trans.type === 'income' ? 'text-green-600' : 'text-red-600'
                }`}>
                  {trans.type === 'income' ? '+' : '-'}₹{trans.amount.toFixed(0)}
                </p>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};

export default DashboardPage;