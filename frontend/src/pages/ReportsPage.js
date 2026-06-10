import React, { useState } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { BarChart3 } from 'lucide-react';
import { toast } from 'sonner';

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

const ReportsPage = () => {
  const [transactions, setTransactions] = useState([]);
  const [limit, setLimit] = useState('50');
  const [loading, setLoading] = useState(false);

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/transactions`, { params: { limit: parseInt(limit) } });
      setTransactions(res.data);
    } catch (error) {
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  const stats = transactions.reduce((acc, trans) => {
    if (trans.type === 'income') {
      acc.income += trans.amount;
    } else {
      acc.expense += trans.amount;
    }
    return acc;
  }, { income: 0, expense: 0 });

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Transaction Reports</h1>
          <p className="text-gray-600 mt-1">View and analyze your family expenses</p>
        </div>
        <BarChart3 className="w-10 h-10 text-purple-600" />
      </div>

      <Card className="p-6">
        <div className="flex gap-4 mb-6">
          <Select value={limit} onValueChange={setLimit}>
            <SelectTrigger className="w-40" data-testid="limit-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="25">Last 25</SelectItem>
              <SelectItem value="50">Last 50</SelectItem>
              <SelectItem value="100">Last 100</SelectItem>
              <SelectItem value="500">Last 500</SelectItem>
            </SelectContent>
          </Select>
          <Button data-testid="load-button" onClick={fetchTransactions} disabled={loading}>
            {loading ? 'Loading...' : 'Load Transactions'}
          </Button>
        </div>

        {transactions.length > 0 && (
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-4 bg-green-50 rounded-lg border border-green-200">
              <p className="text-sm text-green-700 font-medium">Total Income</p>
              <p className="text-2xl font-bold text-green-900">₹{stats.income.toFixed(0)}</p>
            </div>
            <div className="p-4 bg-red-50 rounded-lg border border-red-200">
              <p className="text-sm text-red-700 font-medium">Total Expense</p>
              <p className="text-2xl font-bold text-red-900">₹{stats.expense.toFixed(0)}</p>
            </div>
          </div>
        )}

        <div className="overflow-x-auto" data-testid="transactions-table">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left p-3">Date</th>
                <th className="text-left p-3">Description</th>
                <th className="text-left p-3">Category</th>
                <th className="text-right p-3">Amount</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center p-8 text-gray-500">
                    Click "Load Transactions" to view reports
                  </td>
                </tr>
              ) : (
                transactions.map((trans) => (
                  <tr key={trans.id} className="border-b hover:bg-gray-50">
                    <td className="p-3">{new Date(trans.date).toLocaleDateString()}</td>
                    <td className="p-3">{trans.description}</td>
                    <td className="p-3">
                      <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-sm">
                        {CATEGORY_DISPLAY[trans.category] || trans.category}
                      </span>
                    </td>
                    <td className={`p-3 text-right font-semibold ${
                      trans.type === 'income' ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {trans.type === 'income' ? '+' : '-'}₹{trans.amount.toFixed(0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export default ReportsPage;