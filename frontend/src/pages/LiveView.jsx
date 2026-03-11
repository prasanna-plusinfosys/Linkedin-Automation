import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Play, Square, Activity } from 'lucide-react';

const API_BASE = 'http://localhost:3001/api';

export default function LiveView() {
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState([]);
  const [statusLoading, setStatusLoading] = useState(true);
  const [timestamp, setTimestamp] = useState(Date.now());
  const logsEndRef = useRef(null);

  useEffect(() => {
    checkStatus();
    
    // Poll for status and logs
    const interval = setInterval(() => {
      checkStatus();
      if (isRunning) {
        fetchLogs();
        setTimestamp(Date.now());
      }
    }, 2000);
    
    return () => clearInterval(interval);
  }, [isRunning]);

  // Auto-scroll logs
  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const checkStatus = async () => {
    try {
      const res = await axios.get(`${API_BASE}/status`);
      setIsRunning(res.data.running);
      setStatusLoading(false);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await axios.get(`${API_BASE}/logs`);
      setLogs(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const toggleAutomation = async () => {
    try {
      if (isRunning) {
        await axios.post(`${API_BASE}/stop`);
        setIsRunning(false);
      } else {
        await axios.post(`${API_BASE}/start`);
        setIsRunning(true);
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to toggle automation');
    }
  };

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent flex items-center gap-3">
          <Activity size={24} className={isRunning ? 'text-emerald-400 animate-pulse' : 'text-neutral-500'} />
          Live Agent View
        </h2>
        
        <button 
          onClick={toggleAutomation}
          disabled={statusLoading}
          className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-medium transition-all shadow-lg ${
            isRunning 
              ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20 shadow-red-500/10' 
              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
          }`}
        >
          {isRunning ? (
             <><Square size={18} fill="currentColor" /> Stop Automation</>
          ) : (
             <><Play size={18} fill="currentColor" /> Start Automation</>
          )}
        </button>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-0">
        
        {/* Browser Screenshot */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-neutral-800 bg-neutral-950/50 flex justify-between items-center">
            <div className="flex items-center gap-2">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
                <div className="w-3 h-3 rounded-full bg-amber-500/80"></div>
                <div className="w-3 h-3 rounded-full bg-emerald-500/80"></div>
              </div>
              <span className="ml-2 text-sm font-medium text-neutral-400 font-mono">agent-browser</span>
            </div>
            {isRunning && (
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            )}
          </div>
          <div className="flex-1 bg-black p-4 flex items-center justify-center relative min-h-[400px]">
            <img 
              src={`${API_BASE}/screenshot?t=${timestamp}`}
              alt="Browser View" 
              className="max-w-full max-h-full object-contain rounded border border-neutral-800"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
              onLoad={(e) => {
                e.target.style.display = 'block';
              }}
            />
            {(!isRunning) && (
              <div className="absolute inset-0 bg-black/80 flex items-center justify-center backdrop-blur-sm">
                <div className="text-center space-y-3">
                  <Activity size={48} className="mx-auto text-neutral-600" />
                  <p className="text-neutral-500 font-medium">Agent Idle. Click Start to view browser feed.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Terminal Logs */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden flex flex-col font-mono">
          <div className="px-4 py-3 border-b border-neutral-800 bg-neutral-900/50">
            <span className="text-sm font-medium text-neutral-400">Terminal Output</span>
          </div>
          <div className="max-h-[500px] h-full overflow-y-auto p-4 text-sm text-neutral-300 space-y-1">
            {logs.map((log, i) => {
              // Simple color coding based on log content
              let color = 'text-neutral-300';
              if (log.toLowerCase().includes('error') || log.toLowerCase().includes('failed')) color = 'text-red-400';
              if (log.toLowerCase().includes('success') || log.toLowerCase().includes('sent')) color = 'text-emerald-400';
              if (log.toLowerCase().includes('warn')) color = 'text-amber-400';
              
              return (
                <div key={i} className={`whitespace-pre-wrap break-words ${color}`}>
                  {log}
                </div>
              );
            })}
            {logs.length === 0 && (
              <div className="text-neutral-600 italic">No logs available...</div>
            )}
            <div ref={logsEndRef} />
          </div>
        </div>

      </div>
    </div>
  );
}
