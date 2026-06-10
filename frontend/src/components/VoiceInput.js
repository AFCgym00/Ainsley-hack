import React, { useState, useRef, useEffect } from 'react';
import { Button } from './ui/button';
import { Mic, MicOff } from 'lucide-react';
import { toast } from 'sonner';

/**
 * VoiceInput - Free browser-based Web Speech API microphone button.
 * Supports Hindi-English mixed speech ('hi-IN' which handles Hinglish well in Chrome).
 *
 * Props:
 *   onTranscript(text) - called continuously with interim+final transcript while recording.
 *   onFinal(text)      - called once when recording stops with the final transcript.
 *   lang               - default 'hi-IN', fallback 'en-IN'.
 *   className          - extra classes for the button.
 *   size               - shadcn Button size (default 'icon').
 */
const VoiceInput = ({ onTranscript, onFinal, lang = 'hi-IN', className = '', size = 'icon' }) => {
  const [isListening, setIsListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const recognitionRef = useRef(null);
  const finalTranscriptRef = useRef('');

  useEffect(() => {
    const SpeechRecognition =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = finalTranscriptRef.current;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += transcript + ' ';
        } else {
          interim += transcript;
        }
      }
      finalTranscriptRef.current = finalText;
      const liveText = (finalText + interim).trim();
      if (onTranscript) onTranscript(liveText);
    };

    recognition.onerror = (event) => {
      if (event.error === 'no-speech') return; // ignore harmless errors
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        toast.error('Mic permission denied. Browser settings mein mic allow kariye.');
      } else if (event.error !== 'aborted') {
        toast.error(`Voice error: ${event.error}`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      const finalText = finalTranscriptRef.current.trim();
      if (finalText && onFinal) onFinal(finalText);
    };

    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.stop();
      } catch (e) {
        // already stopped
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const toggleListening = () => {
    if (!supported) {
      toast.error('Aapke browser mein voice recognition support nahi hai. Chrome/Edge use kariye.');
      return;
    }
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch (e) {
        // ignore
      }
      setIsListening(false);
    } else {
      finalTranscriptRef.current = '';
      try {
        recognitionRef.current?.start();
        setIsListening(true);
        toast.success('Suniye, bol rahe ho... 🎙️', { duration: 1500 });
      } catch (e) {
        toast.error('Mic shuru nahi ho paya');
      }
    }
  };

  if (!supported) {
    return (
      <Button
        type="button"
        variant="outline"
        size={size}
        disabled
        title="Voice not supported in this browser"
        className={className}
        data-testid="voice-input-unsupported"
      >
        <MicOff className="w-4 h-4" />
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant={isListening ? 'destructive' : 'outline'}
      size={size}
      onClick={toggleListening}
      title={isListening ? 'Stop recording' : 'Bolke bataiye'}
      className={`${className} ${isListening ? 'animate-pulse' : ''}`}
      data-testid={isListening ? 'voice-input-stop' : 'voice-input-start'}
    >
      {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
    </Button>
  );
};

export default VoiceInput;
