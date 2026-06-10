import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Calculator, ArrowRight, Users } from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SettlementsPage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const calculateSettlements = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/settlements/calculate`);
      setData(res.data);
      toast.success('Settlement calculated successfully!');
    } catch (error) {
      toast.error('Failed to calculate settlements');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    calculateSettlements();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-lg">Calculating...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="settlements-page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Calculator className="w-8 h-8 text-purple-600" />
            Family Settlements
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Automatic calculation of family dues
          </p>
        </div>
        <Button onClick={calculateSettlements} disabled={loading}>
          {loading ? 'Calculating...' : 'Recalculate'}
        </Button>
      </div>

      {data && (
        <>
          {/* Family Overview */}
          <Card className="p-6 bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-900 dark:to-pink-900">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
              <Users className="w-5 h-5" />
              Family Overview
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-white dark:bg-gray-800 rounded-lg">
                <p className="text-sm text-gray-600 dark:text-gray-400">Total Family Income</p>
                <p className="text-3xl font-bold text-green-600">₹{data.total_family_income?.toFixed(0)}</p>
              </div>
              <div className="text-center p-4 bg-white dark:bg-gray-800 rounded-lg">
                <p className="text-sm text-gray-600 dark:text-gray-400">Total Family Expense</p>
                <p className="text-3xl font-bold text-red-600">₹{data.total_family_expense?.toFixed(0)}</p>
              </div>
            </div>
          </Card>

          {/* Individual Balances */}
          <Card className="p-6">
            <h3 className="text-xl font-bold mb-4">Individual Balances</h3>
            <div className="space-y-3">
              {Object.entries(data.balances || {}).map(([userId, balance]) => (
                <div key={userId} className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                  <div>
                    <p className="font-medium">{balance.name}</p>
                    <div className="flex gap-4 text-sm mt-1">
                      <span className="text-green-600">Income: ₹{balance.income.toFixed(0)}</span>
                      <span className="text-red-600">Expense: ₹{balance.expense.toFixed(0)}</span>
                    </div>
                  </div>
                  <div className={`text-xl font-bold ${
                    balance.balance >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {balance.balance >= 0 ? '+' : ''}₹{balance.balance.toFixed(0)}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Settlements */}
          {data.settlements && data.settlements.length > 0 ? (
            <Card className="p-6 border-2 border-purple-200 dark:border-purple-800">
              <h3 className="text-xl font-bold mb-4">Who Owes Whom?</h3>
              <div className="space-y-3">
                {data.settlements.map((settlement, idx) => (
                  <div key={idx} className="flex items-center gap-4 p-4 bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900 dark:to-pink-900 rounded-lg">
                    <div className="flex-1">
                      <p className="font-medium">{settlement.from}</p>
                    </div>
                    <ArrowRight className="w-5 h-5 text-purple-600" />
                    <div className="flex-1">
                      <p className="font-medium">{settlement.to}</p>
                    </div>
                    <div className="text-xl font-bold text-purple-600">
                      ₹{settlement.amount.toFixed(0)}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <Card className="p-6 text-center">
              <p className="text-gray-600 dark:text-gray-400">
                🎉 All settled! No dues among family members.
              </p>
            </Card>
          )}
        </>
      )}
    </div>
  );
};

export default SettlementsPage;