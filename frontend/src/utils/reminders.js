// Daily Reminder Utility
export const scheduleDaily Reminder = () => {
  if ('Notification' in window && 'serviceWorker' in navigator) {
    // Request notification permission
    Notification.requestPermission().then(permission => {
      if (permission === 'granted') {
        // Schedule daily reminder at 8 PM
        const now = new Date();
        const reminder = new Date();
        reminder.setHours(20, 0, 0, 0); // 8 PM
        
        if (now > reminder) {
          // If past 8 PM today, schedule for tomorrow
          reminder.setDate(reminder.getDate() + 1);
        }
        
        const timeUntilReminder = reminder.getTime() - now.getTime();
        
        setTimeout(() => {
          sendDailyReminder();
          // Repeat every 24 hours
          setInterval(sendDailyReminder, 24 * 60 * 60 * 1000);
        }, timeUntilReminder);
      }
    });
  }
};

const sendDailyReminder = () => {
  if ('serviceWorker' in navigator && 'PushManager' in window) {
    navigator.serviceWorker.ready.then(registration => {
      registration.showNotification('Shaikh Family Portal', {
        body: 'Aaj ka kharch dalna mat bhooliye! Track your expenses now.',
        icon: '/logo192.png',
        badge: '/logo192.png',
        tag: 'daily-reminder',
        requireInteraction: false,
        vibrate: [200, 100, 200],
        data: {
          url: '/dashboard'
        }
      });
    });
  }
};

// Budget alert helper
export const checkBudgetAlert = (totalExpense, budget = 50000) => {
  if (totalExpense > budget * 0.8) {
    if ('Notification' in window && Notification.permission === 'granted') {
      navigator.serviceWorker.ready.then(registration => {
        registration.showNotification('Budget Alert', {
          body: `Bhai, is mahine ${totalExpense.toFixed(0)} ho gaya. Budget limit ke kareeb hain!`,
          icon: '/logo192.png',
          tag: 'budget-alert',
          vibrate: [200, 100, 200, 100, 200]
        });
      });
    }
  }
};
