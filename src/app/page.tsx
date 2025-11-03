"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, RotateCcw, Clock, Timer, BarChart3, Calendar } from 'lucide-react';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

type Mode = 'stopwatch' | 'timer';
type ViewMode = 'tracker' | 'analytics';
type TimeRange = 'today' | 'week' | 'month' | 'year';

interface Session {
  startTime: number;
  endTime?: number;
  duration: number;
  mode: Mode;
  date: string;
}

interface DayData {
  date: string;
  totalMinutes: number;
  sessions: Session[];
}

const TimeTracker = () => {
  const [mode, setMode] = useState<Mode>('stopwatch');
  const [viewMode, setViewMode] = useState<ViewMode>('tracker');
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [timerDuration, setTimerDuration] = useState(25 * 60);
  const [timerRemaining, setTimerRemaining] = useState(timerDuration);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [timeRange, setTimeRange] = useState<TimeRange>('today');
  const [isEditingTimer, setIsEditingTimer] = useState(false);
  const [tempMinutes, setTempMinutes] = useState('25');

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    loadSessions();

    const savedMode = localStorage.getItem('trackerMode') as Mode | null;
    const savedStartTime = localStorage.getItem('startTime');
    const savedTimerDuration = localStorage.getItem('timerDuration');
    const savedTimerStart = localStorage.getItem('timerStartTime');

    if (savedMode) setMode(savedMode);
    if (savedTimerDuration) {
      const duration = parseInt(savedTimerDuration, 10);
      setTimerDuration(duration);
      setTimerRemaining(duration);
    }

    if (savedStartTime) {
      const start = parseInt(savedStartTime, 10);
      setStartTime(start);
      setIsRunning(true);

      if (savedMode === 'stopwatch') {
        setElapsedTime(Math.floor((Date.now() - start) / 1000));
      } else if (savedTimerStart && savedTimerDuration) {
        const timerStart = parseInt(savedTimerStart, 10);
        const elapsed = Math.floor((Date.now() - timerStart) / 1000);
        const remaining = Math.max(0, parseInt(savedTimerDuration || '0', 10) - elapsed);
        setTimerRemaining(remaining);
      }
    }
  }, []);

  const loadSessions = async () => {
    try {
      const res = await fetch('/api/sessions');
      if (!res.ok) {
        throw new Error('Server responded with an error');
      }
      const data = await res.json();
      if (data.length > 0) {
        setSessions(data);
        localStorage.setItem('allSessions', JSON.stringify(data));
        console.log('Loaded sessions from DB');
      }
    } catch (e) {
      console.error('Failed to fetch sessions from DB, loading from localStorage.', e);
      const saved = localStorage.getItem('allSessions');
      if (saved) {
        try {
          setSessions(JSON.parse(saved));
        } catch (parseError) {
          console.error('Failed to parse sessions from localStorage', parseError);
        }
      }
    }
  };

  const saveSessions = async (newSessions: Session[]) => {
    setSessions(newSessions);
    localStorage.setItem('allSessions', JSON.stringify(newSessions));
  
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newSessions),
      });
      if (!res.ok) {
        throw new Error('Failed to sync to DB');
      }
      console.log('Successfully synced sessions to DB');
    } catch (e) {
      console.error('Failed to sync sessions to DB', e);
    }
  };

  const handleStop = useCallback(() => {
    if (!startTime) return;

    const endTime = Date.now();
    const duration = Math.floor((endTime - startTime) / 1000);

    const session: Session = {
      startTime,
      endTime,
      duration,
      mode,
      date: new Date(startTime).toISOString().split('T')[0],
    };

    const newSessions = [...sessions, session];
    saveSessions(newSessions);

    setIsRunning(false);
    setStartTime(null);
    localStorage.removeItem('startTime');
    localStorage.removeItem('timerStartTime');

    if (mode === 'stopwatch') {
      setElapsedTime(0);
    } else {
      setTimerRemaining(timerDuration);
    }
  }, [startTime, sessions, mode, timerDuration]);

  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        if (mode === 'stopwatch' && startTime) {
          setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
        } else if (mode === 'timer') {
          setTimerRemaining(prev => {
            const newRemaining = prev - 1;
            if (newRemaining <= 0) {
              handleStop();
              return 0;
            }
            return newRemaining;
          });
        }
      }, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning, mode, startTime, handleStop]);

  const handleStart = () => {
    const now = Date.now();
    setStartTime(now);
    setIsRunning(true);
    localStorage.setItem('trackerMode', mode);
    localStorage.setItem('startTime', now.toString());

    if (mode === 'timer') {
      localStorage.setItem('timerStartTime', now.toString());
      localStorage.setItem('timerDuration', timerDuration.toString());
      setTimerRemaining(timerDuration);
    } else {
      setElapsedTime(0);
    }
  };

  const handleReset = () => {
    setIsRunning(false);
    setStartTime(null);
    setElapsedTime(0);
    setTimerRemaining(timerDuration);
    localStorage.removeItem('startTime');
    localStorage.removeItem('timerStartTime');
  };

  const switchMode = (newMode: Mode) => {
    if (isRunning) {
      handleStop();
    }
    setMode(newMode);
    setElapsedTime(0);
    setTimerRemaining(timerDuration);
  };

  const setTimerMinutes = () => {
    const minutes = parseInt(tempMinutes, 10) || 25;
    const seconds = minutes * 60;
    setTimerDuration(seconds);
    setTimerRemaining(seconds);
    setIsEditingTimer(false);
  };

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getFilteredSessions = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    return sessions.filter(session => {
      const sessionDate = new Date(session.startTime);

      switch (timeRange) {
        case 'today':
          return sessionDate >= today;
        case 'week': {
          const weekAgo = new Date(today);
          weekAgo.setDate(weekAgo.getDate() - 7);
          return sessionDate >= weekAgo;
        }
        case 'month': {
          const monthAgo = new Date(today);
          monthAgo.setMonth(monthAgo.getMonth() - 1);
          return sessionDate >= monthAgo;
        }
        case 'year': {
          const yearAgo = new Date(today);
          yearAgo.setFullYear(yearAgo.getFullYear() - 1);
          return sessionDate >= yearAgo;
        }
        default:
          return true;
      }
    });
  };

  const getDayData = (): DayData[] => {
    const filtered = getFilteredSessions();
    const dayMap = new Map<string, DayData>();

    filtered.forEach(session => {
      const date = session.date;
      if (!dayMap.has(date)) {
        dayMap.set(date, { date, totalMinutes: 0, sessions: [] });
      }
      const dayData = dayMap.get(date)!;
      dayData.totalMinutes += session.duration / 60;
      dayData.sessions.push(session);
    });

    return Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  };

  const getChartData = () => {
    const dayData = getDayData();
    return dayData.map(day => ({
      date: new Date(day.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      hours: parseFloat((day.totalMinutes / 60).toFixed(1))
    }));
  };

  const getTodayTotal = () => {
    const today = new Date().toISOString().split('T')[0];
    const todaySessions = sessions.filter(s => s.date === today);
    const totalSeconds = todaySessions.reduce((sum, s) => sum + s.duration, 0);
    return formatTime(totalSeconds);
  };

  const getTodaySessions = () => {
    const today = new Date().toISOString().split('T')[0];
    return sessions.filter(s => s.date === today).sort((a, b) => b.startTime - a.startTime);
  };

  const renderTimelineBar = () => {
    const today = new Date().toISOString().split('T')[0];
    const todaySessions = sessions.filter(s => s.date === today && s.endTime);
    
    const allSessions: Session[] = [...todaySessions];
    if (isRunning && startTime) {
      allSessions.push({
        startTime,
        endTime: Date.now(),
        duration: Math.floor((Date.now() - startTime) / 1000),
        mode,
        date: today
      });
    }

    const hours = Array.from({ length: 24 }, (_, i) => {
      const hourStart = new Date();
      hourStart.setHours(i, 0, 0, 0);
      const hourEnd = new Date();
      hourEnd.setHours(i, 59, 59, 999);
      
      const hourStartTime = hourStart.getTime();
      const hourEndTime = hourEnd.getTime();
      
      let workedMinutes = 0;
      
      allSessions.forEach(session => {
        if (!session.endTime) return;
        
        const sessionStart = Math.max(session.startTime, hourStartTime);
        const sessionEnd = Math.min(session.endTime, hourEndTime);
        
        if (sessionEnd > sessionStart) {
          workedMinutes += (sessionEnd - sessionStart) / 1000 / 60;
        }
      });
      
      const workedPercentage = Math.min((workedMinutes / 60) * 100, 100);
      
      return {
        hour: i,
        label: i === 0 ? '12 AM' : i === 12 ? '12 PM' : i < 12 ? `${i} AM` : `${i - 12} PM`,
        workedPercentage,
        workedMinutes: Math.round(workedMinutes)
      };
    });

    return (
      <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-2xl border-4 border-blue-200">
        <h2 className="text-2xl sm:text-3xl font-bold mb-4 sm:mb-6 text-blue-600" style={{ fontFamily: 'Pacifico, cursive' }}>⭐ Today&apos;s Timeline</h2>
        
        <div className="space-y-1">
          {hours.map(({ hour, label, workedPercentage, workedMinutes }) => (
            <div key={hour} className="flex items-center gap-1 sm:gap-2">
              <div className="w-12 sm:w-16 text-xs text-purple-400 text-right font-semibold">{label}</div>
              <div className="flex-1 h-5 sm:h-6 bg-pink-50 rounded-full relative overflow-hidden border-2 border-pink-200">
                <div 
                  className="h-full bg-gradient-to-r from-pink-400 to-purple-400 transition-all duration-300 rounded-full"
                  style={{ width: `${workedPercentage}%` }}
                />
                {workedMinutes > 0 && (
                  <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white">
                    {workedMinutes}m ✨
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 text-xs sm:text-sm text-purple-600 font-semibold">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-gradient-to-r from-pink-400 to-purple-400 rounded"></div>
            <span>Working Time 💖</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-pink-50 rounded border-2 border-pink-200"></div>
            <span>Idle Time 🌸</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-pink-300 via-purple-200 to-blue-200 text-gray-800 p-3 sm:p-4">
      <style jsx>{`
        @import url('https://fonts.googleapis.com/css2?family=Pacifico&display=swap');
      `}</style>
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row justify-between items-center mb-6 sm:mb-8 gap-4">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 bg-clip-text text-transparent py-3 sm:py-5 text-center sm:text-left" style={{ fontFamily: 'Pacifico, cursive' }}>✨Oj&apos;s  Time Tracker ✨</h1>
          <div className="flex gap-2 sm:gap-3">
            <button
              onClick={() => setViewMode('tracker')}
              className={`px-3 sm:px-5 py-2 sm:py-2.5 rounded-full flex items-center gap-1 sm:gap-2 transition shadow-lg font-semibold text-sm sm:text-base ${
                viewMode === 'tracker' ? 'bg-gradient-to-r from-pink-400 to-pink-500 text-white' : 'bg-white text-pink-500 hover:shadow-xl'
              }`}
            >
              <Clock size={18} className="sm:w-5 sm:h-5" />
              <span className="hidden sm:inline">Tracker</span>
            </button>
            <button
              onClick={() => setViewMode('analytics')}
              className={`px-3 sm:px-5 py-2 sm:py-2.5 rounded-full flex items-center gap-1 sm:gap-2 transition shadow-lg font-semibold text-sm sm:text-base ${
                viewMode === 'analytics' ? 'bg-gradient-to-r from-purple-400 to-purple-500 text-white' : 'bg-white text-purple-500 hover:shadow-xl'
              }`}
            >
              <BarChart3 size={18} className="sm:w-5 sm:h-5" />
              <span className="hidden sm:inline">Analytics</span>
            </button>
          </div>
        </div>

        {viewMode === 'tracker' ? (
          <div className="space-y-4 sm:space-y-6">
            <div className="flex gap-2 sm:gap-4 justify-center">
              <button
                onClick={() => switchMode('stopwatch')}
                className={`px-4 sm:px-8 py-2 sm:py-3 rounded-full flex items-center gap-1 sm:gap-2 transition shadow-lg font-semibold text-sm sm:text-base ${
                  mode === 'stopwatch' ? 'bg-gradient-to-r from-pink-400 to-pink-500 text-white' : 'bg-white text-pink-500 hover:shadow-xl'
                }`}
              >
                <Clock size={18} className="sm:w-5 sm:h-5" />
                ⏱️ <span className="hidden xs:inline">Stopwatch</span>
              </button>
              <button
                onClick={() => switchMode('timer')}
                className={`px-4 sm:px-8 py-2 sm:py-3 rounded-full flex items-center gap-1 sm:gap-2 transition shadow-lg font-semibold text-sm sm:text-base ${
                  mode === 'timer' ? 'bg-gradient-to-r from-purple-400 to-purple-500 text-white' : 'bg-white text-purple-500 hover:shadow-xl'
                }`}
              >
                <Timer size={18} className="sm:w-5 sm:h-5" />
                ⏲️ <span className="hidden xs:inline">Timer</span>
              </button>
            </div>

            <div className="bg-white rounded-3xl p-6 sm:p-12 text-center shadow-2xl border-4 border-pink-200">
              <div className="text-4xl sm:text-5xl md:text-7xl font-mono font-bold mb-6 sm:mb-8 bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 bg-clip-text text-transparent">
                {mode === 'stopwatch' ? formatTime(elapsedTime) : formatTime(timerRemaining)}
              </div>

              {mode === 'timer' && !isRunning && (
                <div className="mb-6 sm:mb-8">
                  {isEditingTimer ? (
                    <div className="flex flex-col sm:flex-row gap-2 justify-center items-center">
                      <input
                        type="number"
                        value={tempMinutes}
                        onChange={(e) => setTempMinutes(e.target.value)}
                        className="w-20 sm:w-24 px-3 sm:px-4 py-2 bg-pink-50 border-2 border-pink-300 rounded-full text-center text-pink-600 font-semibold text-sm sm:text-base"
                        placeholder="Minutes"
                      />
                      <span className="text-pink-600 font-semibold text-sm sm:text-base">minutes</span>
                      <button
                        onClick={setTimerMinutes}
                        className="px-4 py-2 bg-gradient-to-r from-pink-400 to-pink-500 text-white rounded-full hover:shadow-lg font-semibold text-sm sm:text-base"
                      >
                        Set ✨
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setIsEditingTimer(true);
                        setTempMinutes(Math.floor(timerDuration / 60).toString());
                      }}
                      className="text-pink-500 hover:text-purple-500 font-semibold text-sm sm:text-base"
                    >
                      💖 Set Timer Duration
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
                {!isRunning ? (
                  <button
                    onClick={handleStart}
                    className="px-8 sm:px-10 py-4 sm:py-5 bg-gradient-to-r from-pink-400 to-purple-400 hover:from-pink-500 hover:to-purple-500 text-white rounded-full flex items-center justify-center gap-2 text-lg sm:text-xl transition shadow-lg font-semibold"
                  >
                    <Play size={20} className="sm:w-6 sm:h-6" />
                    Start ⭐
                  </button>
                ) : (
                  <button
                    onClick={handleStop}
                    className="px-8 sm:px-10 py-4 sm:py-5 bg-gradient-to-r from-pink-400 to-purple-400 hover:from-pink-500 hover:to-purple-500 text-white rounded-full flex items-center justify-center gap-2 text-lg sm:text-xl transition shadow-lg font-semibold"
                  >
                    <Pause size={20} className="sm:w-6 sm:h-6" />
                    Stop 🌟
                  </button>
                )}
                <button
                  onClick={handleReset}
                  className="px-8 sm:px-10 py-4 sm:py-5 bg-white hover:bg-pink-50 text-pink-500 rounded-full flex items-center justify-center gap-2 text-lg sm:text-xl transition border-4 border-pink-300 font-semibold"
                >
                  <RotateCcw size={20} className="sm:w-6 sm:h-6" />
                  Reset 🔄
                </button>
              </div>
            </div>

            {renderTimelineBar()}

            <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-2xl border-4 border-purple-200">
              <h2 className="text-2xl sm:text-3xl font-bold mb-3 sm:mb-4 text-purple-600" style={{ fontFamily: 'Pacifico, cursive' }}>💖 Today&apos;s Sessions</h2>
              <div className="text-3xl sm:text-4xl md:text-5xl font-bold bg-gradient-to-r from-pink-500 to-purple-500 bg-clip-text text-transparent mb-4 sm:mb-6">{getTodayTotal()}</div>
              
              <div className="space-y-2">
                {getTodaySessions().map((session, idx) => (
                  <div key={idx} className="bg-gradient-to-r from-pink-50 to-purple-50 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-2 border-pink-200 shadow-md">
                    <div>
                      <span className="text-xs sm:text-sm text-purple-600 font-semibold">
                        {new Date(session.startTime).toLocaleTimeString()} - {session.endTime ? new Date(session.endTime).toLocaleTimeString() : 'In Progress ✨'}
                      </span>
                    </div>
                    <div className="font-mono font-bold text-pink-600 text-sm sm:text-base">{formatTime(session.duration)}</div>
                  </div>
                ))}
                {getTodaySessions().length === 0 && (
                  <p className="text-purple-400 text-center py-4 font-semibold text-sm sm:text-base">No sessions today yet 🌸</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-6">
            <div className="flex flex-wrap gap-2 justify-center">
              {(['today', 'week', 'month', 'year'] as TimeRange[]).map(range => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`px-4 sm:px-5 py-2 sm:py-2.5 rounded-full capitalize transition shadow-lg font-semibold text-sm sm:text-base ${
                    timeRange === range ? 'bg-gradient-to-r from-pink-400 to-purple-400 text-white' : 'bg-white text-purple-500 hover:shadow-xl'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>

            <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-2xl border-4 border-pink-200">
              <h2 className="text-2xl sm:text-3xl font-bold mb-4 sm:mb-6 text-pink-600" style={{ fontFamily: 'Pacifico, cursive' }}>💫 Work Hours</h2>
              <ResponsiveContainer width="100%" height={250} className="sm:h-[300px]">
                <BarChart data={getChartData()}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f9a8d4" />
                  <XAxis dataKey="date" stroke="#a855f7" tick={{ fontSize: 12 }} />
                  <YAxis stroke="#a855f7" tick={{ fontSize: 12 }} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fff', border: '2px solid #f9a8d4', borderRadius: '1rem', fontSize: '12px' }}
                    labelStyle={{ color: '#db2777', fontWeight: 'bold' }}
                  />
                  <Bar dataKey="hours" fill="url(#colorGradient)" radius={[12, 12, 0, 0]} />
                  <defs>
                    <linearGradient id="colorGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f472b6" />
                      <stop offset="100%" stopColor="#a855f7" />
                    </linearGradient>
                  </defs>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-2xl border-4 border-blue-200">
              <h2 className="text-2xl sm:text-3xl font-bold mb-3 sm:mb-4 text-blue-600" style={{ fontFamily: 'Pacifico, cursive' }}>🌈 Daily Breakdown</h2>
              <div className="space-y-2 sm:space-y-3">
                {getDayData().reverse().map((day, idx) => (
                  <div key={idx} className="bg-gradient-to-r from-pink-50 to-blue-50 rounded-2xl p-3 sm:p-4 border-2 border-purple-200 shadow-md">
                    <div className="flex justify-between items-center mb-2">
                      <div className="flex items-center gap-2">
                        <Calendar size={18} className="sm:w-5 sm:h-5 text-purple-500" />
                        <span className="font-bold text-purple-600 text-sm sm:text-base">{new Date(day.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                      </div>
                      <span className="text-lg sm:text-xl font-bold bg-gradient-to-r from-pink-500 to-purple-500 bg-clip-text text-transparent">{(day.totalMinutes / 60).toFixed(1)}h ✨</span>
                    </div>
                    <div className="text-xs sm:text-sm text-purple-500 font-semibold">{day.sessions.length} session{day.sessions.length !== 1 ? 's' : ''} 💖</div>
                  </div>
                ))}
                {getDayData().length === 0 && (
                  <p className="text-purple-400 text-center py-6 sm:py-8 font-semibold text-sm sm:text-base">No data for this period 🌸</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TimeTracker;