import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Plus, Edit, Trash2, Search } from 'lucide-react';
import { toast } from 'sonner';
import TransactionModal from '../components/TransactionModal';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CATEGORIES = [
  'Light Bill', 'Mobile Bill', 'Rent', 'Maintenance', 'Tax',
  'School Fees', 'Salary', 'Loan EMI', 'Internet', 'Water',
  'Food', 'Other'
];

const TransactionsPage = () => {
  const [transactions, setTransactions] = useState([]);
  const [filteredTransactions, setFilteredTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    fetchTransactions();
  }, []);

  useEffect(() => {
    filterTransactions();
  }, [transactions, searchTerm, typeFilter, categoryFilter]);

  const fetchTransactions = async () => {
    try {
      const res = await axios.get(`${API}/transactions`);
      setTransactions(res.data);
    } catch (error) {
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  const filterTransactions = () => {
    let filtered = [...transactions];

    if (searchTerm) {
      filtered = filtered.filter(t => 
        t.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.category.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (typeFilter !== 'all') {
      filtered = filtered.filter(t => t.type === typeFilter);
    }

    if (categoryFilter !== 'all') {
      filtered = filtered.filter(t => t.category === categoryFilter);
    }

    setFilteredTransactions(filtered);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this transaction?')) return;
    
    try {
      await axios.delete(`${API}/transactions/${id}`);
      toast.success('Transaction deleted');
      fetchTransactions();
    } catch (error) {
      toast.error('Failed to delete transaction');
    }
  };

  const handleEdit = (transaction) => {
    setEditingTransaction(transaction);
    setShowModal(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-lg" style={{ color: 'var(--text-secondary)' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="transactions-page">
      <div className="flex justify-between items-center">
        <h1 
          className="text-4xl font-light tracking-tight" 
          style={{ fontFamily: 'Manrope, sans-serif', color: 'var(--text-primary)' }}
        >
          Transactions
        </h1>
        <Button 
          data-testid="add-transaction-button"
          onClick={() => {
            setEditingTransaction(null);
            setShowModal(true);
          }}
          style={{ backgroundColor: '#B75D46', color: '#FFFFFF' }}
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Transaction
        </Button>
      </div>

      <Card 
        className="p-6 border rounded-lg"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
            <Input
              data-testid="search-input"
              placeholder="Search transactions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger data-testid="type-filter">
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
            </SelectContent>
          </Select>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger data-testid="category-filter">
              <SelectValue placeholder="Filter by category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {CATEGORIES.map(cat => (
                <SelectItem key={cat} value={cat}>{cat}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button 
            data-testid="clear-filters-button"
            variant="outline"
            onClick={() => {
              setSearchTerm('');
              setTypeFilter('all');
              setCategoryFilter('all');
            }}
          >
            Clear Filters
          </Button>
        </div>

        <div className="space-y-2" data-testid="transactions-list">
          {filteredTransactions.length === 0 ? (
            <div className="text-center py-12" style={{ color: 'var(--text-secondary)' }}>
              No transactions found
            </div>
          ) : (
            filteredTransactions.map((trans) => (
              <div 
                key={trans.id}
                data-testid={`transaction-item-${trans.id}`}
                className="flex items-center justify-between p-4 rounded border transition-colors hover:bg-opacity-50"
                style={{ 
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--surface-muted)'
                }}
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <div>
                      <p className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        {trans.description}
                      </p>
                      <div className="flex gap-2 text-sm mt-1">
                        <span className="px-2 py-0.5 rounded text-xs font-medium" 
                          style={{ 
                            backgroundColor: trans.type === 'income' ? '#5A826520' : '#D1605320',
                            color: trans.type === 'income' ? '#5A8265' : '#D16053'
                          }}
                        >
                          {trans.type}
                        </span>
                        <span style={{ color: 'var(--text-secondary)' }}>{trans.category}</span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {new Date(trans.date).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <p 
                    className="text-xl font-medium min-w-[120px] text-right"
                    style={{ color: trans.type === 'income' ? '#5A8265' : '#D16053' }}
                  >
                    {trans.type === 'income' ? '+' : '-'}₹{trans.amount.toFixed(2)}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      data-testid={`edit-transaction-${trans.id}`}
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEdit(trans)}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      data-testid={`delete-transaction-${trans.id}`}
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(trans.id)}
                      style={{ color: '#D16053' }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {showModal && (
        <TransactionModal
          transaction={editingTransaction}
          onClose={() => {
            setShowModal(false);
            setEditingTransaction(null);
          }}
          onSuccess={() => {
            setShowModal(false);
            setEditingTransaction(null);
            fetchTransactions();
          }}
        />
      )}
    </div>
  );
};

export default TransactionsPage;