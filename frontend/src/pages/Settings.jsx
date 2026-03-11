import { useState, useEffect } from 'react';
import axios from 'axios';
import { Save, AlertCircle } from 'lucide-react';

const API_BASE = 'http://localhost:3001/api';

export default function Settings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    axios.get(`${API_BASE}/settings`)
      .then(res => {
        setSettings(res.data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await axios.post(`${API_BASE}/settings`, settings);
      setSaveMessage('Settings saved successfully!');
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (err) {
      setSaveMessage('Error saving settings.');
    } finally {
      setSaving(false);
    }
  };

  const updateDelay = (key, value) => {
    setSettings(prev => ({
      ...prev,
      delays: {
        ...prev.delays,
        [key]: parseInt(value) || 0
      }
    }));
  };

  if (loading || !settings) return <div className="text-neutral-400">Loading settings...</div>;

  return (
    <div className="max-w-4xl space-y-8">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">
          Configuration
        </h2>
        
        <button 
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
        >
          <Save size={18} />
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {saveMessage && (
        <div className={`p-4 rounded-lg flex items-center gap-3 ${saveMessage.includes('Error') ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
          <AlertCircle size={18} />
          {saveMessage}
        </div>
      )}

      {/* Delays Section */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 bg-neutral-950/30">
          <h3 className="text-lg font-semibold text-neutral-200">Automation Delays</h3>
          <p className="text-sm text-neutral-500">Configure delays in milliseconds (1000ms = 1s). Random delays will be picked between min and max to mimic human behavior.</p>
        </div>
        
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-sm font-medium text-neutral-400">Min Action Delay (ms)</label>
            <input 
              type="number" 
              value={settings.delays.minBetweenActions} 
              onChange={e => updateDelay('minBetweenActions', e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 text-neutral-200 rounded-lg px-4 py-2.5 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-neutral-400">Max Action Delay (ms)</label>
            <input 
              type="number" 
              value={settings.delays.maxBetweenActions} 
              onChange={e => updateDelay('maxBetweenActions', e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 text-neutral-200 rounded-lg px-4 py-2.5 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-neutral-400">Min Message Delay (ms)</label>
            <input 
              type="number" 
              value={settings.delays.minBetweenMessages} 
              onChange={e => updateDelay('minBetweenMessages', e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 text-neutral-200 rounded-lg px-4 py-2.5 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-neutral-400">Max Message Delay (ms)</label>
            <input 
              type="number" 
              value={settings.delays.maxBetweenMessages} 
              onChange={e => updateDelay('maxBetweenMessages', e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 text-neutral-200 rounded-lg px-4 py-2.5 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Ollama Prompt Section */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
         <div className="px-6 py-4 border-b border-neutral-800 bg-neutral-950/30">
          <h3 className="text-lg font-semibold text-neutral-200">LLM Generation Prompt</h3>
          <p className="text-sm text-neutral-500">Customize the system prompt given to Ollama for generating personalized messages.</p>
        </div>
        <div className="p-6">
          <textarea 
            value={settings.prompt}
            onChange={e => setSettings({...settings, prompt: e.target.value})}
            rows={6}
            className="w-full bg-neutral-950 border border-neutral-800 text-neutral-200 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 transition-colors resize-y font-mono text-sm leading-relaxed"
            placeholder="Enter the system prompt..."
          />
        </div>
      </div>

    </div>
  );
}
