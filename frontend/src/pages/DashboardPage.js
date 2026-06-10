import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Plus, TrendingUp, TrendingDown, Wallet, Building2 } from 'lucide-react';
import { toast } from 'sonner';
import TransactionModal from '../components/TransactionModal';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const DashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [categoryTotals, setCategoryTotals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [statsRes, recentRes, categoryRes] = await Promise.all([
        axios.get(`${API}/dashboard/stats`),
        axios.get(`${API}/dashboard/recent-transactions`),
        axios.get(`${API}/dashboard/category-totals`)
      ]);
      setStats(statsRes.data);
      setRecentTransactions(recentRes.data);
      setCategoryTotals(categoryRes.data);
    } catch (error) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-lg" style={{ color: 'var(--text-secondary)' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="dashboard-page">
      <div className="flex justify-between items-center">
        <h1 
          className="text-4xl font-light tracking-tight" 
          style={{ fontFamily: 'Manrope, sans-serif', color: 'var(--text-primary)' }}
        >
          Dashboard
        </h1>
        <Button 
          data-testid="add-transaction-button"
          onClick={() => setShowModal(true)}
          style={{ backgroundColor: '#B75D46', color: '#FFFFFF' }}
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Transaction
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card 
          data-testid="net-profit-card"
          className="p-6 border rounded-lg transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                Net Profit
              </p>
              <p className="text-4xl font-light" style={{ color: '#5A8265' }}>
                ₹{stats?.net_profit?.toFixed(2) || '0.00'}
              </p>
            </div>
            {stats?.net_profit >= 0 ? (
              <TrendingUp className="w-8 h-8" style={{ color: '#5A8265' }} />
            ) : (
              <TrendingDown className="w-8 h-8" style={{ color: '#D16053' }} />
            )}
          </div>
        </Card>

        <Card 
          data-testid="cash-in-hand-card"
          className="p-6 border rounded-lg transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                Cash in Hand
              </p>
              <p className="text-4xl font-light" style={{ color: 'var(--text-primary)' }}>
                ₹{stats?.cash_in_hand?.toFixed(2) || '0.00'}
              </p>
            </div>
            <Wallet className="w-8 h-8" style={{ color: '#B75D46' }} />
          </div>
        </Card>

        <Card 
          data-testid="bank-balance-card"
          className="p-6 border rounded-lg transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                Bank Balance
              </p>
              <p className="text-4xl font-light" style={{ color: 'var(--text-primary)' }}>
                ₹{stats?.bank_balance?.toFixed(2) || '0.00'}
              </p>
            </div>
            <Building2 className="w-8 h-8" style={{ color: '#B75D46' }} />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card 
          data-testid="income-card"
          className="p-6 border rounded-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <p className="text-xs uppercase tracking-[0.2em] font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
            Total Income
          </p>
          <p className="text-2xl font-medium" style={{ color: '#5A8265' }}>
            ₹{stats?.total_income?.toFixed(2) || '0.00'}
          </p>
        </Card>

        <Card 
          data-testid="expenses-card"
          className="p-6 border rounded-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <p className="text-xs uppercase tracking-[0.2em] font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
            Total Expenses
          </p>
          <p className="text-2xl font-medium" style={{ color: '#D16053' }}>
            ₹{stats?.total_expenses?.toFixed(2) || '0.00'}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card 
          className="p-6 border rounded-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <h3 className="text-xl font-medium mb-4" style={{ fontFamily: 'Manrope, sans-serif', color: 'var(--text-primary)' }}>
            Recent Transactions
          </h3>
          <div className="space-y-3" data-testid="recent-transactions-list">
            {recentTransactions.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>No transactions yet</p>
            ) : (
              recentTransactions.map((trans) => (
                <div 
                  key={trans.id} 
                  className="flex justify-between items-center p-3 rounded border"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
                  data-testid={`transaction-${trans.id}`}
                >
                  <div>
                    <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{trans.description}</p>
                    <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{trans.category}</p>
                  </div>
                  <p 
                    className="text-lg font-medium"
                    style={{ color: trans.type === 'income' ? '#5A8265' : '#D16053' }}
                  >
                    {trans.type === 'income' ? '+' : '-'}₹{trans.amount.toFixed(2)}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card 
          className="p-6 border rounded-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <h3 className="text-xl font-medium mb-4" style={{ fontFamily: 'Manrope, sans-serif', color: 'var(--text-primary)' }}>
            Category Breakdown
          </h3>
          <div className="space-y-3" data-testid="category-totals-list">
            {categoryTotals.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>No categories yet</p>
            ) : (
              categoryTotals.slice(0, 8).map((cat) => (
                <div 
                  key={cat.category} 
                  className="flex justify-between items-center"
                  data-testid={`category-${cat.category}`}
                >
                  <p style={{ color: 'var(--text-primary)' }}>{cat.category}</p>
                  <p 
                    className="font-medium"
                    style={{ color: cat.total >= 0 ? '#5A8265' : '#D16053' }}
                  >
                    ₹{Math.abs(cat.total).toFixed(2)}
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {showModal && (
        <TransactionModal
          onClose={() => setShowModal(false)}
          onSuccess={() => {
            setShowModal(false);
            fetchDashboardData();
          }}
        />
      )}
    </div>
  );
};

export default DashboardPage;