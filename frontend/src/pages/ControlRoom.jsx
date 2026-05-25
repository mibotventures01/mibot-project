import React, { useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import RobotCard from '../components/RobotCard';
import { useRobots } from '../context/RobotContext';
import api from '../api/axios';

const Dashboard = () => {
    const navigate = useNavigate();
    const { robots, loading, error, mergeTelemetry } = useRobots();

    const wsMapRef = useRef({});
    const heartbeatRef = useRef({});

    // Replace the subscribeToRobot in ControlRoom.jsx
const subscribeToRobot = useCallback((robotId) => {
    if (!robotId || wsMapRef.current[robotId]) return;

    // Use a small delay to stagger handshake startup
    setTimeout(() => {
        const ws = new WebSocket(`ws://${window.location.hostname}:5000/api/telemetry/ws/${robotId}`);
        
        ws.onopen = () => console.log(`📡 WS: [${robotId}] Connection Established`);
        
        ws.onmessage = (e) => {
            try {
                const data = JSON.parse(e.data);
                if (data.ping) return; // Ignore pings
                const rid = (data?.robot_id || robotId).trim().toUpperCase();
                mergeTelemetry(rid, {
                    battery: data.battery,
                    cams: data.cams,
                    active: data.active,
                    temp: data.temp,
                });
            } catch { }
        };

        ws.onclose = () => { 
            delete wsMapRef.current[robotId]; 
        };
        
        ws.onerror = (err) => {
            console.error(`WebSocket Error [${robotId}]:`, err);
            ws.close();
        };
        
        wsMapRef.current[robotId] = ws;
    }, 100); // 100ms offset per robot
}, [mergeTelemetry]);

    useEffect(() => {
        robots.forEach(r => subscribeToRobot(r.id));

        const activeIds = new Set(robots.map(r => r.id));
        Object.keys(wsMapRef.current).forEach(id => {
            if (!activeIds.has(id)) {
                wsMapRef.current[id].onclose = null;
                wsMapRef.current[id].close();
                delete wsMapRef.current[id];
            }
        });
    }, [robots, subscribeToRobot]);

    useEffect(() => {
        const bootstrap = async () => {
            try {
                const res = await api.get('/api/robots/');
                const data = res.data?.robots || (Array.isArray(res.data) ? res.data : []);
                data.filter(r => r.is_online).forEach(r => subscribeToRobot(r.id));
            } catch (error) {
                console.error("Bootstrap subscriber initialization error:", error);
            }
        };
        bootstrap();
    }, [subscribeToRobot]);

    useEffect(() => {
        return () => {
            Object.values(wsMapRef.current).forEach(ws => { ws.onclose = null; ws.close(); });
            wsMapRef.current = {};
            heartbeatRef.current = {};
        };
    }, []);

    const onlineCount = robots.filter(r => r.is_online).length;
    const offlineCount = robots.length - onlineCount;

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="flex items-center gap-3 text-gray-400">
                    <div className="w-4 h-4 border-2 border-gray-300 border-t-blue-500 rounded-full animate-spin" />
                    <span className="text-sm font-medium">Scanning fleet…</span>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50">
            <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest leading-none mb-1">
                            MiBOT Fleet Command
                        </p>
                        <h1 className="text-lg font-bold text-gray-900 leading-none">Control Room</h1>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-1.5">
                            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                            <span className="text-xs font-bold text-green-700">{onlineCount} Online</span>
                        </div>
                        {offlineCount > 0 && (
                            <div className="flex items-center gap-2 bg-gray-100 border border-gray-200 rounded-lg px-3 py-1.5">
                                <div className="w-2 h-2 rounded-full bg-gray-400" />
                                <span className="text-xs font-bold text-gray-500">{offlineCount} Offline</span>
                            </div>
                        )}
                        <div className="h-5 w-px bg-gray-200" />
                        <span className="text-xs text-gray-400 font-medium">{robots.length} total units</span>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-6 py-8">
                {error && (
                    <div className="mb-6 flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600 font-medium">
                        <span className="text-red-400">⚠</span> {error}
                    </div>
                )}

                {robots.length > 0 && (
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-4">
                        Active Units — {robots.length}
                    </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {robots.length > 0 ? (
                        robots.map(robot => (
                            <div key={robot.id}
                                onClick={() => navigate(`/telemetry/${robot.id}`)}
                                className="cursor-pointer transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99]">
                                <RobotCard robot={robot} />
                            </div>
                        ))
                    ) : (
                        <div className="col-span-full py-32 flex flex-col items-center justify-center text-center border-2 border-dashed border-gray-200 rounded-2xl bg-white">
                            <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                                <span className="text-2xl">📡</span>
                            </div>
                            <p className="text-sm font-bold text-gray-500 uppercase tracking-widest">No Active Units</p>
                            <p className="text-xs text-gray-400 mt-2 max-w-xs">
                                Ensure robots are running main.py and connected.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Dashboard;