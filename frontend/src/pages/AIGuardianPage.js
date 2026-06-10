import React, { useState, useRef, useEffect } from 'react';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useAuth } from '../contexts/AuthContext';
import { Send, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import VoiceInput from '../components/VoiceInput';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AIGuardianPage = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(scrollToBottom, [messages]);

  useEffect(() => {
    // Welcome message
    if (messages.length === 0) {
      const welcomeMsg = user?.is_zaheer_bhai 
        ? "🕊️ Assalamu Alaikum Zaheer Bhai! Kaise hain aap? Aapki tabiyat kaisi hai? Main yahaan hoon aapki madad karne ke liye. Allah aapko sehat aur khushiyan de. 🤲"
        : "Namaste! 🙏 Main aapka Family Guardian hoon. Aapke financial matters mein madad ke liye yahaan hoon. Kuch poochna chahte hain?";
      
      setMessages([{ role: 'assistant', content: welcomeMsg }]);
    }
  }, [user, messages.length]);

  const handleSend = async () => {
    if (!input.trim()) return;

    const userMessage = input;
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API}/ai/guardian`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: userMessage })
      });

      if (!response.ok) throw new Error('AI Guardian unavailable');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let aiResponse = '';

      // Add placeholder for AI response
      setMessages(prev => [...prev, { role: 'assistant', content: '', streaming: true }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') break;
            aiResponse += data;
            
            // Update last message with streaming content
            setMessages(prev => {
              const newMessages = [...prev];
              newMessages[newMessages.length - 1] = { role: 'assistant', content: aiResponse };
              return newMessages;
            });
          }
        }
      }
    } catch (error) {
      toast.error('AI Guardian connection failed');
      setMessages(prev => prev.slice(0, -1)); // Remove failed message
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6" data-testid="ai-guardian-page">
      <div className="text-center">
        <h1 className="text-4xl font-bold flex items-center justify-center gap-3">
          <Sparkles className="w-10 h-10 text-purple-600" />
          AI Family Guardian
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          {user?.is_zaheer_bhai
            ? '🕊️ Zaheer Bhai ke liye special caring assistant'
            : `${user?.name ? user.name + ' bhai' : 'Aapka'} caring family advisor — humesha aapke saath`}
        </p>
      </div>

      <Card className="h-[600px] flex flex-col border-2 border-purple-200 dark:border-purple-800">
        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl p-4 ${
                  msg.role === 'user'
                    ? 'bg-purple-600 text-white'
                    : 'bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-900 dark:to-pink-900 border border-purple-200 dark:border-purple-700'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="border-t dark:border-gray-700 p-4">
          <div className="flex gap-2">
            <VoiceInput
              onTranscript={(text) => setInput(text)}
              onFinal={(text) => setInput(text)}
            />
            <Input
              data-testid="ai-chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !loading && handleSend()}
              placeholder="Apna sawaal yahan likhiye ya 🎙️ se boliye..."
              disabled={loading}
              className="flex-1"
            />
            <Button
              data-testid="ai-send-button"
              onClick={handleSend}
              disabled={loading || !input.trim()}
              className="bg-purple-600 hover:bg-purple-700"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-gray-500 mt-2 text-center">
            💡 Tip: Mic dabaiye aur boliye &ldquo;Is mahine kitna kharch hua?&rdquo; ya &ldquo;Daily motivation do&rdquo;
          </p>
        </div>
      </Card>
    </div>
  );
};

export default AIGuardianPage;