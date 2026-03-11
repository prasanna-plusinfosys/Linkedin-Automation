import { useState, useEffect } from 'react';
import axios from 'axios';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Users, Send, CheckCircle2 } from 'lucide-react';
import { format, subDays } from 'date-fns';

const API_BASE = 'http://localhost:3001/api';

export default function Dashboard() {
  const [stats, setStats] = useState({ todayCount: 0, totalSent: 0, activeContacts: 0 });
  const [history, setHistory] = useState([]);
  const [chartData, setChartData] = useState([]);
  const [dateRange, setDateRange] = useState({
    start: format(subDays(new Date(), 7), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });

  useEffect(() => {
    fetchStats();
    fetchHistory();
  }, [dateRange]);

  const fetchStats = async () => {
    try {
      const res = await axios.get(`${API_BASE}/stats`);
      setStats(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchHistory = async () => {
    try {
      const res = await axios.get(`${API_BASE}/history?startDate=${dateRange.start}&endDate=${dateRange.end}`);
      setHistory(res.data);
      
      // Aggregate for chart
      const grouped = res.data.reduce((acc, curr) => {
        const date = format(new Date(curr.sent_at), 'MMM dd');
        acc[date] = (acc[date] || 0) + 1;
        return acc;
      }, {});
      
      const data = Object.keys(grouped).map(k => ({ date: k, messages: grouped[k] })).reverse();
      setChartData(data);
    } catch (err) {
      console.error(err);
    }
  };

  const StatCard = ({ title, value, icon, color }) => (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 flex items-center gap-4">
      <div className={`p-4 rounded-lg bg-${color}-500/10 text-${color}-400`}>
        {icon}
      </div>
      <div>
        <p className="text-neutral-400 text-sm font-medium">{title}</p>
        <p className="text-3xl font-bold text-neutral-100">{value}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">
        Overview
      </h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard title="Messages Today" value={stats.todayCount} icon={<Send size={24} />} color="blue" />
        <StatCard title="Total Sent" value={stats.totalSent} icon={<CheckCircle2 size={24} />} color="emerald" />
        <StatCard title="Active Contacts" value={stats.activeContacts} icon={<Users size={24} />} color="purple" />
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-semibold text-neutral-200">Activity Over Time</h3>
          <div className="flex gap-2">
            <input 
              type="date" 
              value={dateRange.start} 
              onChange={e => setDateRange({...dateRange, start: e.target.value})}
              className="bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-md px-3 py-1.5 focus:outline-none focus:border-blue-500"
            />
            <span className="text-neutral-500 py-1.5">to</span>
            <input 
              type="date" 
              value={dateRange.end} 
              onChange={e => setDateRange({...dateRange, end: e.target.value})}
              className="bg-neutral-800 border border-neutral-700 text-neutral-200 rounded-md px-3 py-1.5 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
              <XAxis dataKey="date" stroke="#a3a3a3" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#a3a3a3" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip 
                contentStyle={{ backgroundColor: '#171717', border: '1px solid #262626', borderRadius: '8px' }}
                itemStyle={{ color: '#60a5fa' }}
              />
              <Line type="monotone" dataKey="messages" stroke="#3b82f6" strokeWidth={3} dot={{ fill: '#3b82f6', r: 4 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800">
          <h3 className="text-lg font-semibold text-neutral-200">Recent Messages</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-neutral-950/50 text-neutral-400 text-sm">
              <tr>
                <th className="px-6 py-3 font-medium">Date</th>
                <th className="px-6 py-3 font-medium">Recipient</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Message Snippet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800 text-sm">
              {history.map((item) => (
                <tr key={item.id} className="hover:bg-neutral-800/50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-neutral-300">
                    {format(new Date(item.sent_at), 'MMM dd, yyyy HH:mm')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="text-neutral-200 font-medium">{item.full_name}</span>
                      <span className="text-neutral-500 text-xs truncate max-w-[200px]">{item.headline}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {item.delivery_status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-neutral-400 max-w-[300px] truncate">
                    {item.message_content}
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan="4" className="px-6 py-8 text-center text-neutral-500">
                    No messages found for this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
