import React, { useState } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { BarChart3, FileDown, FileSpreadsheet, Search, Calendar } from 'lucide-react';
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
  const [reportData, setReportData] = useState(null);
  const [period, setPeriod] = useState('monthly');
  const [category, setCategory] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const params = { period, category };
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const res = await axios.get(`${API}/reports/summary`, { params });
      setReportData(res.data);
    } catch (error) {
      toast.error('Failed to load report');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const res = await axios.get(`${API}/search`, { params: { q: searchQuery } });
      setSearchResults(res.data);
      toast.success(`Found ${res.data.length} results`);
    } catch (error) {
      toast.error('Search failed');
    }
  };

  const exportReport = async (format) => {
    setExporting(true);
    try {
      const params = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const res = await axios.get(`${API}/reports/export/${format}`, {
        params,
        responseType: 'blob'
      });

      const blob = new Blob([res.data], {
        type: format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `family_report_${new Date().toISOString().split('T')[0]}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(`${format.toUpperCase()} downloaded successfully!`);
    } catch (error) {
      toast.error(`Failed to export ${format.toUpperCase()}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className=\"space-y-6\" data-testid=\"reports-page\">
      <div className=\"flex items-center justify-between\">
        <div>
          <h1 className=\"text-3xl font-bold\">📊 Reports & Analytics</h1>
          <p className=\"text-gray-600 mt-1 dark:text-gray-400\">Analyze your family expenses & income</p>
        </div>
        <BarChart3 className=\"w-10 h-10 text-purple-600\" />
      </div>

      {/* Search Section */}
      <Card className=\"p-6 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900 dark:to-indigo-900\">
        <h3 className=\"text-lg font-bold mb-3 flex items-center gap-2\">
          <Search className=\"w-5 h-5\" />
          Search Transactions
        </h3>
        <div className=\"flex gap-2\">
          <Input
            data-testid=\"search-input\"
            placeholder=\"Search by description or category...\"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className=\"flex-1\"
          />
          <Button data-testid=\"search-button\" onClick={handleSearch}>
            <Search className=\"w-4 h-4 mr-2\" />
            Search
          </Button>
        </div>

        {searchResults.length > 0 && (
          <div className=\"mt-4 space-y-2 max-h-64 overflow-y-auto\">
            {searchResults.map((trans, idx) => (
              <div key={idx} className=\"flex justify-between items-center p-3 bg-white dark:bg-gray-800 rounded-lg\">
                <div>
                  <p className=\"font-medium\">{trans.description}</p>
                  <p className=\"text-sm text-gray-600 dark:text-gray-400\">
                    {CATEGORY_DISPLAY[trans.category]} • {new Date(trans.date).toLocaleDateString()}
                  </p>
                </div>
                <p className={`text-lg font-bold ${
                  trans.type === 'income' ? 'text-green-600' : 'text-red-600'
                }`}>
                  {trans.type === 'income' ? '+' : '-'}₹{trans.amount.toFixed(0)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Report Filters */}
      <Card className=\"p-6\">
        <h3 className=\"text-lg font-bold mb-4 flex items-center gap-2\">
          <Calendar className=\"w-5 h-5\" />
          Generate Report
        </h3>
        
        <div className=\"grid grid-cols-1 md:grid-cols-5 gap-4 mb-4\">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger data-testid=\"period-select\">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value=\"daily\">📅 Daily</SelectItem>
              <SelectItem value=\"weekly\">📆 Weekly</SelectItem>
              <SelectItem value=\"monthly\">📊 Monthly</SelectItem>
              <SelectItem value=\"yearly\">📈 Yearly</SelectItem>
            </SelectContent>
          </Select>

          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger data-testid=\"category-filter\">
              <SelectValue placeholder=\"All Categories\" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value=\"all\">All Categories</SelectItem>
              {Object.entries(CATEGORY_DISPLAY).map(([id, name]) => (
                <SelectItem key={id} value={id}>{name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            type=\"date\"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            placeholder=\"Start Date\"
            data-testid=\"start-date\"
          />

          <Input
            type=\"date\"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            placeholder=\"End Date\"
            data-testid=\"end-date\"
          />

          <Button 
            data-testid=\"generate-report\" 
            onClick={fetchReport} 
            disabled={loading}
            className=\"bg-purple-600 hover:bg-purple-700\"
          >
            {loading ? 'Loading...' : 'Generate'}
          </Button>
        </div>

        {/* Export Buttons */}
        <div className=\"flex gap-3\">
          <Button
            data-testid=\"export-pdf\"
            onClick={() => exportReport('pdf')}
            disabled={exporting}
            variant=\"outline\"
            className=\"flex items-center gap-2\"
          >
            <FileDown className=\"w-4 h-4\" />
            Export PDF
          </Button>
          <Button
            data-testid=\"export-excel\"
            onClick={() => exportReport('excel')}
            disabled={exporting}
            variant=\"outline\"
            className=\"flex items-center gap-2\"
          >
            <FileSpreadsheet className=\"w-4 h-4\" />
            Export Excel
          </Button>
        </div>
      </Card>

      {/* Report Results */}
      {reportData && (
        <Card className=\"p-6\">
          <div className=\"flex justify-between items-center mb-4\">
            <h3 className=\"text-xl font-bold\">{period.charAt(0).toUpperCase() + period.slice(1)} Report</h3>
            <div className=\"grid grid-cols-3 gap-4 text-sm\">
              <div className=\"text-center\">
                <p className=\"text-gray-600 dark:text-gray-400\">Income</p>
                <p className=\"text-lg font-bold text-green-600\">₹{reportData.summary?.income?.toFixed(0) || '0'}</p>
              </div>
              <div className=\"text-center\">
                <p className=\"text-gray-600 dark:text-gray-400\">Expense</p>
                <p className=\"text-lg font-bold text-red-600\">₹{reportData.summary?.expense?.toFixed(0) || '0'}</p>
              </div>
              <div className=\"text-center\">
                <p className=\"text-gray-600 dark:text-gray-400\">Balance</p>
                <p className=\"text-lg font-bold text-blue-600\">₹{reportData.summary?.balance?.toFixed(0) || '0'}</p>
              </div>
            </div>
          </div>

          {reportData.data.length === 0 ? (
            <p className=\"text-center text-gray-500 py-8\">No data found for selected filters</p>
          ) : (
            <div className=\"overflow-x-auto\">
              <table className=\"w-full\">
                <thead>
                  <tr className=\"border-b\">
                    <th className=\"text-left p-3\">Period</th>
                    <th className=\"text-right p-3\">Income</th>
                    <th className=\"text-right p-3\">Expense</th>
                    <th className=\"text-right p-3\">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.data.map((row, idx) => (
                    <tr key={idx} className=\"border-b hover:bg-gray-50 dark:hover:bg-gray-800\">
                      <td className=\"p-3\">{row.period}</td>
                      <td className=\"p-3 text-right text-green-600 font-semibold\">₹{row.income.toFixed(0)}</td>
                      <td className=\"p-3 text-right text-red-600 font-semibold\">₹{row.expense.toFixed(0)}</td>
                      <td className=\"p-3 text-right text-blue-600 font-bold\">₹{row.balance.toFixed(0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

export default ReportsPage;
