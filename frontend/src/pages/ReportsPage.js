import React, { useState } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { FileDown, FileText, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import { useOffline } from '../contexts/OfflineContext';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ReportsPage = () => {
  const { isOnline } = useOffline();
  const [period, setPeriod] = useState('monthly');
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/reports/summary`, {
        params: { period }
      });
      setReportData(res.data);
    } catch (error) {
      toast.error('Failed to load report');
    } finally {
      setLoading(false);
    }
  };

  const exportReport = async (format) => {
    if (!isOnline) {
      toast.error('Export is not available offline');
      return;
    }

    setExporting(true);
    try {
      const res = await axios.get(`${API}/reports/export/${format}`, {
        responseType: 'blob'
      });

      const blob = new Blob([res.data], {
        type: format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `financial_report_${new Date().toISOString().split('T')[0]}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(`${format.toUpperCase()} report downloaded`);
    } catch (error) {
      toast.error(`Failed to export ${format.toUpperCase()}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div>
        <h1 
          className="text-4xl font-light tracking-tight" 
          style={{ fontFamily: 'Manrope, sans-serif', color: 'var(--text-primary)' }}
        >
          Reports
        </h1>
        <p className="mt-2" style={{ color: 'var(--text-secondary)', fontFamily: 'IBM Plex Sans, sans-serif' }}>
          Generate and export financial reports
        </p>
      </div>

      <Card 
        className="p-6 border rounded-lg"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <div className="flex flex-col md:flex-row gap-4 mb-6">
          <div className="flex-1">
            <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>
              Report Period
            </label>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger data-testid="period-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end gap-2">
            <Button 
              data-testid="generate-report-button"
              onClick={fetchReport}
              disabled={loading}
              style={{ backgroundColor: '#B75D46', color: '#FFFFFF' }}
            >
              <FileText className="w-4 h-4 mr-2" />
              Generate Report
            </Button>
          </div>
        </div>

        <div className="flex gap-3">
          <Button 
            data-testid="export-pdf-button"
            onClick={() => exportReport('pdf')}
            disabled={exporting || !isOnline}
            variant="outline"
          >
            <FileDown className="w-4 h-4 mr-2" />
            Export PDF
          </Button>
          <Button 
            data-testid="export-excel-button"
            onClick={() => exportReport('excel')}
            disabled={exporting || !isOnline}
            variant="outline"
          >
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Export Excel
          </Button>
        </div>

        {!isOnline && (
          <div className="mt-4 p-3 rounded" style={{ backgroundColor: '#D1605320', color: '#D16053' }}>
            Export features are disabled while offline
          </div>
        )}
      </Card>

      {reportData && (
        <Card 
          className="p-6 border rounded-lg"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          data-testid="report-data-card"
        >
          <h3 className="text-xl font-medium mb-4" style={{ fontFamily: 'Manrope, sans-serif', color: 'var(--text-primary)' }}>
            {period.charAt(0).toUpperCase() + period.slice(1)} Report
          </h3>

          {reportData.data.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)' }}>No data available for the selected period</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                    <th className="text-left p-3" style={{ color: 'var(--text-primary)' }}>Period</th>
                    <th className="text-right p-3" style={{ color: 'var(--text-primary)' }}>Total Amount</th>
                    <th className="text-right p-3" style={{ color: 'var(--text-primary)' }}>Transactions</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.data.map((row, idx) => (
                    <tr 
                      key={idx} 
                      className="border-b transition-colors hover:bg-opacity-50"
                      style={{ borderColor: 'var(--border)' }}
                      data-testid={`report-row-${idx}`}
                    >
                      <td className="p-3" style={{ color: 'var(--text-primary)' }}>{row.period}</td>
                      <td 
                        className="p-3 text-right font-medium"
                        style={{ color: row.total >= 0 ? '#5A8265' : '#D16053' }}
                      >
                        ₹{Math.abs(row.total).toFixed(2)}
                      </td>
                      <td className="p-3 text-right" style={{ color: 'var(--text-secondary)' }}>
                        {row.count}
                      </td>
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