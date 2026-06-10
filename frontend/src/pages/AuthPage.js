import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AuthPage = () => {
  const { login } = useAuth();
  const [step, setStep] = useState(1);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSendOTP = async (e) => {
    e.preventDefault();
    if (!phoneNumber) {
      toast.error('Please enter phone number');
      return;
    }
    
    setLoading(true);
    try {
      await axios.post(`${API}/auth/send-otp`, { phone_number: phoneNumber });
      toast.success('OTP sent successfully');
      setStep(2);
    } catch (error) {
      const message = error.response?.data?.detail || 'Failed to send OTP. Using demo mode (OTP: 123456)';
      toast.info(message);
      setStep(2);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    if (!otp || !name) {
      toast.error('Please enter OTP and name');
      return;
    }
    
    setLoading(true);
    try {
      const res = await axios.post(`${API}/auth/verify-otp`, {
        phone_number: phoneNumber,
        code: otp,
        name: name
      });
      login(res.data.token, res.data.user);
      toast.success('Login successful');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div 
        className="hidden md:block relative bg-cover bg-center"
        style={{
          backgroundImage: `linear-gradient(rgba(0,0,0,0.3), rgba(0,0,0,0.3)), url('https://images.unsplash.com/photo-1624324381691-fc1bb5a2dafe?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2ODh8MHwxfHNlYXJjaHwxfHxhYnN0cmFjdCUyMHdhcm0lMjBzYW5kJTIwYW5kJTIwZGVlcCUyMGdyZWVuJTIwdGV4dHVyZSUyMGJhY2tncm91bmR8ZW58MHx8fHwxNzgxMTA4ODA0fDA&ixlib=rb-4.1.0&q=85')`
        }}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-white text-center p-8">
            <h1 className="text-5xl font-light tracking-tight mb-4" style={{ fontFamily: 'Manrope, sans-serif' }}>
              Home Management Tracker
            </h1>
            <p className="text-lg" style={{ fontFamily: 'IBM Plex Sans, sans-serif' }}>
              Track your finances with ease
            </p>
          </div>
        </div>
      </div>
      
      <div className="flex items-center justify-center p-8" style={{ backgroundColor: 'var(--background)' }}>
        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <h2 
              className="text-3xl font-medium tracking-tight" 
              style={{ 
                fontFamily: 'Manrope, sans-serif',
                color: 'var(--text-primary)'
              }}
            >
              {step === 1 ? 'Welcome' : 'Verify OTP'}
            </h2>
            <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)', fontFamily: 'IBM Plex Sans, sans-serif' }}>
              {step === 1 ? 'Enter your phone number to continue' : 'Enter the OTP sent to your phone'}
            </p>
          </div>

          {step === 1 ? (
            <form onSubmit={handleSendOTP} className="space-y-6" data-testid="auth-phone-form">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>
                  Phone Number
                </label>
                <Input
                  data-testid="phone-input"
                  type="tel"
                  placeholder="+1234567890"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full"
                  style={{ fontFamily: 'IBM Plex Sans, sans-serif' }}
                />
              </div>
              <Button 
                data-testid="send-otp-button"
                type="submit" 
                disabled={loading}
                className="w-full"
                style={{
                  backgroundColor: '#B75D46',
                  color: '#FFFFFF',
                  fontFamily: 'IBM Plex Sans, sans-serif'
                }}
              >
                {loading ? 'Sending...' : 'Send OTP'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOTP} className="space-y-6" data-testid="auth-otp-form">
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>
                  Your Name
                </label>
                <Input
                  data-testid="name-input"
                  type="text"
                  placeholder="John Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full"
                  style={{ fontFamily: 'IBM Plex Sans, sans-serif' }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>
                  OTP Code
                </label>
                <Input
                  data-testid="otp-input"
                  type="text"
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full"
                  style={{ fontFamily: 'IBM Plex Sans, sans-serif' }}
                />
              </div>
              <div className="flex gap-3">
                <Button 
                  data-testid="back-button"
                  type="button"
                  onClick={() => setStep(1)}
                  variant="outline"
                  className="flex-1"
                >
                  Back
                </Button>
                <Button 
                  data-testid="verify-otp-button"
                  type="submit" 
                  disabled={loading}
                  className="flex-1"
                  style={{
                    backgroundColor: '#B75D46',
                    color: '#FFFFFF',
                    fontFamily: 'IBM Plex Sans, sans-serif'
                  }}
                >
                  {loading ? 'Verifying...' : 'Verify & Login'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthPage;