import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { Badge } from '../components/ui/badge';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import {
  Pencil,
  Trash2,
  Download,
  RefreshCw,
  Search,
  ArrowUpDown,
  FileSpreadsheet,
  Plus,
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CATEGORY_DISPLAY = {
  light_bill: '💡 Light Bill',
  mobile_bill: '📱 Mobile Bill',
  rent: '🏠 Rent',
  maintenance: '🔧 Maintenance',
  tax: '🏛 Tax/GST',
  school_fees: '🏫 School Fees',
  tuition_fees: '📚 Tuition Fees',
  arbi_fees: '📖 Arbi Fees',
  salary: '👨‍🏫 Salary',
  loan_emi: '🏦 Loan EMI',
  internet: '🌐 Internet',
  water_bill: '🚰 Water Bill',
  food: '🍽 Food',
  other: '📦 Other',
};

const PAYMENT_DISPLAY = {
  cash: '💵 Cash',
  phonepe: '📱 PhonePe',
  bank: '🏦 Bank',
};

const emptyForm = {
  id: null,
  type: 'expense',
  category: 'other',
  amount: '',
  description: '',
  payment_method: 'cash',
  date: new Date().toISOString().slice(0, 10),
};

const SortHeader = ({ k, label, sortKey, sortDir, onSort }) => (
  <button
    onClick={() => onSort(k)}
    className="flex items-center gap-1 font-semibold hover:text-purple-700 dark:hover:text-purple-300"
    data-testid={`sort-${k}`}
  >
    {label}
    <ArrowUpDown
      className={`w-3 h-3 ${sortKey === k ? 'text-purple-600' : 'text-gray-400'}`}
    />
  </button>
);

const SpreadsheetPage = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPayment, setFilterPayment] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortKey, setSortKey] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState(null);

  const fetchLedger = async () => {
    setLoading(true);
    try {
      const params = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate + 'T23:59:59';
      if (filterCategory !== 'all') params.category = filterCategory;
      if (filterPayment !== 'all') params.payment_method = filterPayment;
      if (filterType !== 'all') params.type = filterType;
      const res = await axios.get(`${API}/transactions/ledger`, { params });
      setRows(res.data || []);
    } catch (e) {
      toast.error('Ledger load nahi ho paya');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, filterCategory, filterPayment, filterType]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let data = rows;
    if (q) {
      data = rows.filter((r) =>
        [r.description, r.category, r.user_name, r.payment_method, String(r.amount)]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }
    return [...data].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === undefined || av === null) return 1;
      if (bv === undefined || bv === null) return -1;
      if (sortKey === 'amount') return sortDir === 'asc' ? av - bv : bv - av;
      if (sortKey === 'date') {
        return sortDir === 'asc'
          ? new Date(av) - new Date(bv)
          : new Date(bv) - new Date(av);
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [rows, search, sortKey, sortDir]);

  const summary = useMemo(() => {
    const income = filteredRows
      .filter((r) => r.type === 'income')
      .reduce((s, r) => s + (r.amount || 0), 0);
    const expense = filteredRows
      .filter((r) => r.type === 'expense')
      .reduce((s, r) => s + (r.amount || 0), 0);
    return { income, expense, balance: income - expense, count: filteredRows.length };
  }, [filteredRows]);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'amount' || key === 'date' ? 'desc' : 'asc');
    }
  };

  const openEdit = (row) => {
    if (row) {
      setForm({
        id: row.id,
        type: row.type,
        category: row.category,
        amount: row.amount,
        description: row.description,
        payment_method: row.payment_method || 'cash',
        date:
          typeof row.date === 'string'
            ? row.date.slice(0, 10)
            : new Date(row.date).toISOString().slice(0, 10),
      });
    } else {
      setForm({ ...emptyForm });
    }
    setEditOpen(true);
  };

  const handleSave = async () => {
    if (!form.amount || Number(form.amount) <= 0) {
      toast.error('Amount theek se daaliye');
      return;
    }
    if (!form.description.trim()) {
      toast.error('Description daaliye');
      return;
    }
    const payload = {
      type: form.type,
      category: form.category,
      amount: Number(form.amount),
      description: form.description.trim(),
      payment_method: form.payment_method,
      date: new Date(form.date).toISOString(),
    };
    try {
      if (form.id) {
        await axios.put(`${API}/transactions/${form.id}`, payload);
        toast.success('Transaction update ho gaya ✅');
      } else {
        await axios.post(`${API}/transactions`, payload);
        toast.success('Naya transaction add ho gaya ✅');
      }
      setEditOpen(false);
      fetchLedger();
    } catch (e) {
      toast.error('Save nahi ho paya');
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await axios.delete(`${API}/transactions/${deleteId}`);
      toast.success('Hata diya');
      setDeleteId(null);
      fetchLedger();
    } catch (e) {
      toast.error('Delete fail ho gaya');
    }
  };

  const exportCSV = () => {
    const headers = [
      'Date',
      'Type',
      'Category',
      'Amount',
      'Payment',
      'Description',
      'Member',
    ];
    const csv = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          (typeof r.date === 'string' ? r.date : new Date(r.date).toISOString()).slice(
            0,
            10
          ),
          r.type,
          r.category,
          r.amount,
          r.payment_method || 'cash',
          `"${(r.description || '').replace(/"/g, '""')}"`,
          `"${(r.user_name || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `family_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = async () => {
    try {
      const token = localStorage.getItem('token');
      const params = new URLSearchParams();
      if (startDate) params.append('start_date', startDate);
      if (endDate) params.append('end_date', endDate + 'T23:59:59');
      const res = await fetch(`${API}/reports/export/excel?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `family_ledger_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error('Excel export fail');
    }
  };

  return (
    <div className="space-y-6 pb-20" data-testid="spreadsheet-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2 dark:text-white">
            <FileSpreadsheet className="w-8 h-8 text-purple-600" />
            Family Ledger
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Har transaction ek jagah — spreadsheet jaisi clean view. Click karke edit/delete kariye.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            onClick={() => openEdit(null)}
            className="bg-purple-600 hover:bg-purple-700"
            data-testid="ledger-add-btn"
          >
            <Plus className="w-4 h-4 mr-1" /> New Entry
          </Button>
          <Button variant="outline" onClick={fetchLedger} data-testid="ledger-refresh-btn">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Button variant="outline" onClick={exportCSV} data-testid="ledger-export-csv">
            <Download className="w-4 h-4 mr-1" /> CSV
          </Button>
          <Button variant="outline" onClick={exportExcel} data-testid="ledger-export-excel">
            <Download className="w-4 h-4 mr-1" /> Excel
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-4 bg-green-50 dark:bg-green-900/30 border-green-200 dark:border-green-800">
          <p className="text-xs text-green-700 dark:text-green-300 font-medium">Income</p>
          <p className="text-2xl font-bold text-green-900 dark:text-green-100">
            ₹{summary.income.toLocaleString('en-IN')}
          </p>
        </Card>
        <Card className="p-4 bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800">
          <p className="text-xs text-red-700 dark:text-red-300 font-medium">Expense</p>
          <p className="text-2xl font-bold text-red-900 dark:text-red-100">
            ₹{summary.expense.toLocaleString('en-IN')}
          </p>
        </Card>
        <Card className="p-4 bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800">
          <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">Balance</p>
          <p
            className={`text-2xl font-bold ${
              summary.balance >= 0
                ? 'text-blue-900 dark:text-blue-100'
                : 'text-red-900 dark:text-red-100'
            }`}
          >
            ₹{summary.balance.toLocaleString('en-IN')}
          </p>
        </Card>
        <Card className="p-4 bg-purple-50 dark:bg-purple-900/30 border-purple-200 dark:border-purple-800">
          <p className="text-xs text-purple-700 dark:text-purple-300 font-medium">Entries</p>
          <p className="text-2xl font-bold text-purple-900 dark:text-purple-100">
            {summary.count}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <Input
              data-testid="ledger-search"
              placeholder="Search description, member, category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger data-testid="filter-type"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterCategory} onValueChange={setFilterCategory}>
            <SelectTrigger data-testid="filter-category"><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {Object.entries(CATEGORY_DISPLAY).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterPayment} onValueChange={setFilterPayment}>
            <SelectTrigger data-testid="filter-payment"><SelectValue placeholder="Payment" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Payments</SelectItem>
              {Object.entries(PAYMENT_DISPLAY).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            <Input
              data-testid="filter-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="flex-1"
            />
          </div>
          <div className="flex gap-2 lg:col-start-6">
            <Input
              data-testid="filter-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="flex-1"
            />
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="ledger-table">
            <thead className="bg-gray-100 dark:bg-gray-800 border-b">
              <tr>
                <th className="text-left px-3 py-3"><SortHeader k="date" label="Date" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} /></th>
                <th className="text-left px-3 py-3"><SortHeader k="type" label="Type" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} /></th>
                <th className="text-left px-3 py-3"><SortHeader k="category" label="Category" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} /></th>
                <th className="text-right px-3 py-3"><SortHeader k="amount" label="Amount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} /></th>
                <th className="text-left px-3 py-3"><SortHeader k="payment_method" label="Payment" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} /></th>
                <th className="text-left px-3 py-3"><SortHeader k="description" label="Description" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} /></th>
                {user?.role === 'admin' && (
                  <th className="text-left px-3 py-3"><SortHeader k="user_name" label="Member" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} /></th>
                )}
                <th className="text-center px-3 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={user?.role === 'admin' ? 8 : 7} className="text-center py-8 text-gray-500">Loading...</td></tr>
              )}
              {!loading && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={user?.role === 'admin' ? 8 : 7} className="text-center py-12">
                    <p className="text-gray-500 dark:text-gray-400 mb-2">Koi entry nahi mili.</p>
                    <Button variant="outline" size="sm" onClick={() => openEdit(null)}>
                      <Plus className="w-4 h-4 mr-1" /> Pehli entry add karein
                    </Button>
                  </td>
                </tr>
              )}
              {!loading && filteredRows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors"
                  data-testid={`ledger-row-${row.id}`}
                >
                  <td className="px-3 py-2 whitespace-nowrap text-gray-700 dark:text-gray-300">
                    {(typeof row.date === 'string' ? row.date : new Date(row.date).toISOString()).slice(0, 10)}
                  </td>
                  <td className="px-3 py-2">
                    <Badge
                      variant={row.type === 'income' ? 'default' : 'destructive'}
                      className={
                        row.type === 'income'
                          ? 'bg-green-100 text-green-800 hover:bg-green-200 border-green-200'
                          : 'bg-red-100 text-red-800 hover:bg-red-200 border-red-200'
                      }
                    >
                      {row.type}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {CATEGORY_DISPLAY[row.category] || row.category}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${
                      row.type === 'income' ? 'text-green-700' : 'text-red-700'
                    }`}
                  >
                    {row.type === 'income' ? '+' : '-'}₹
                    {Number(row.amount || 0).toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {PAYMENT_DISPLAY[row.payment_method] || row.payment_method || '—'}
                  </td>
                  <td className="px-3 py-2 max-w-xs truncate" title={row.description}>
                    {row.description}
                  </td>
                  {user?.role === 'admin' && (
                    <td className="px-3 py-2 whitespace-nowrap text-gray-600 dark:text-gray-400">
                      {row.user_name || '—'}
                    </td>
                  )}
                  <td className="px-3 py-2 whitespace-nowrap text-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(row)}
                      data-testid={`ledger-edit-${row.id}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteId(row.id)}
                      data-testid={`ledger-delete-${row.id}`}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit/Add Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md" data-testid="ledger-edit-dialog">
          <DialogHeader>
            <DialogTitle>{form.id ? 'Edit Entry' : 'New Entry'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger data-testid="edit-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Category</Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm({ ...form, category: v })}
              >
                <SelectTrigger data-testid="edit-category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(CATEGORY_DISPLAY).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Amount (₹)</Label>
                <Input
                  data-testid="edit-amount"
                  type="number"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">Date</Label>
                <Input
                  data-testid="edit-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">Payment Method</Label>
              <Select
                value={form.payment_method}
                onValueChange={(v) => setForm({ ...form, payment_method: v })}
              >
                <SelectTrigger data-testid="edit-payment"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PAYMENT_DISPLAY).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Input
                data-testid="edit-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g., Sabzi market ka kharcha"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button
              onClick={handleSave}
              className="bg-purple-600 hover:bg-purple-700"
              data-testid="edit-save"
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <DialogContent className="max-w-sm" data-testid="delete-confirm-dialog">
          <DialogHeader>
            <DialogTitle>Pakka delete karna hai?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Ye entry permanently hat jayegi. Wapas nahi aayegi.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              data-testid="confirm-delete"
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SpreadsheetPage;
