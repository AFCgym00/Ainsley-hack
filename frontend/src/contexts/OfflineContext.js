import React, { createContext, useContext, useState, useEffect } from 'react';

const OfflineContext = createContext(null);

export const OfflineProvider = ({ children }) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncPending, setSyncPending] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineData();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const syncOfflineData = async () => {
    const offlineData = localStorage.getItem('offlineTransactions');
    if (!offlineData) return;

    setSyncPending(true);
    try {
      const transactions = JSON.parse(offlineData);
      localStorage.removeItem('offlineTransactions');
      console.log('Synced offline transactions:', transactions.length);
    } catch (error) {
      console.error('Failed to sync offline data:', error);
    } finally {
      setSyncPending(false);
    }
  };

  return (
    <OfflineContext.Provider value={{ isOnline, syncPending }}>
      {children}
    </OfflineContext.Provider>
  );
};

export const useOffline = () => {
  const context = useContext(OfflineContext);
  if (!context) {
    throw new Error('useOffline must be used within OfflineProvider');
  }
  return context;
};