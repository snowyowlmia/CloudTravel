import React, { useState, useEffect, useRef } from 'react';
import { ChatMessage } from '../types';
import { chatWithAgent, extractInfoFromChat } from '../services/geminiService';
import { MessageCircle, X, Send, Wand2, Loader2 } from 'lucide-react';
import { translations, Language } from '../utils/i18n';

interface ChatAgentProps {
  onApplyData: (data: any) => void;
  lang: Language;
}

export const ChatAgent: React.FC<ChatAgentProps> = ({ onApplyData, lang }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const t = translations[lang];

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([{ role: 'model', text: t.chatWelcome }]);
    }
  }, [isOpen, lang]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim()) return;
    const userMsg = input;
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsTyping(true);

    // Format history for Gemini API
    const history = messages.map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
    }));

    const responseText = await chatWithAgent(history, userMsg, lang);
    setMessages(prev => [...prev, { role: 'model', text: responseText }]);
    setIsTyping(false);
  };

  const handleApply = async () => {
    setIsExtracting(true);
    const conversation = messages.map(m => `${m.role}: ${m.text}`).join('\n');
    const extractedData = await extractInfoFromChat(conversation);
    onApplyData(extractedData);
    setIsExtracting(false);
    setIsOpen(false);
  };

  return (
    <>
      {/* Floating Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 bg-morandi-500 hover:bg-morandi-600 text-white p-4 rounded-full shadow-lg transition-all z-50 flex items-center gap-2"
        >
          <MessageCircle size={24} />
          <span className="font-medium pr-2">{t.chatPlan}</span>
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 w-96 h-[500px] bg-white rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden border border-morandi-200 animate-in slide-in-from-bottom-10 fade-in duration-300">
          <div className="bg-morandi-500 p-4 flex justify-between items-center text-white">
            <h3 className="font-medium flex items-center gap-2">
                <Wand2 size={16} /> {t.chatTitle}
            </h3>
            <button onClick={() => setIsOpen(false)} className="hover:bg-white/20 rounded-full p-1">
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-sand-50">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] px-4 py-2 rounded-2xl text-sm ${
                  m.role === 'user' 
                    ? 'bg-morandi-500 text-white rounded-br-none' 
                    : 'bg-white border border-morandi-100 text-morandi-800 rounded-bl-none shadow-sm'
                }`}>
                  {m.text}
                </div>
              </div>
            ))}
            {isTyping && (
               <div className="flex justify-start">
               <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-none border border-morandi-100 shadow-sm flex gap-1">
                 <div className="w-2 h-2 bg-morandi-300 rounded-full animate-bounce" />
                 <div className="w-2 h-2 bg-morandi-300 rounded-full animate-bounce delay-75" />
                 <div className="w-2 h-2 bg-morandi-300 rounded-full animate-bounce delay-150" />
               </div>
             </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Action Area */}
          <div className="p-3 bg-white border-t border-morandi-100">
             {messages.length > 2 && (
                <button 
                    onClick={handleApply}
                    disabled={isExtracting}
                    className="w-full mb-3 bg-morandi-100 text-morandi-700 text-xs py-2 rounded-lg hover:bg-morandi-200 transition-colors flex items-center justify-center gap-2"
                >
                    {isExtracting ? <Loader2 size={14} className="animate-spin"/> : <Wand2 size={14} />}
                    {t.autoFill}
                </button>
             )}
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder={t.typeDetails}
                className="flex-1 bg-sand-50 border border-morandi-200 rounded-full px-4 py-2 text-sm focus:outline-none focus:border-morandi-400"
              />
              <button 
                onClick={handleSend}
                className="bg-morandi-500 text-white p-2 rounded-full hover:bg-morandi-600 transition-colors"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};