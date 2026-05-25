import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    Play, Square, AlertOctagon, Battery, Thermometer,
    Cpu, Camera, ShieldAlert, Zap, ArrowLeft, RefreshCw, Terminal, Wifi, WifiOff
} from 'lucide-react';
import api from '../api/axios';

const MAX_LOGS = 150;
const ts = () => new Date().toLocaleTimeString('en-GB', { hour12: false });

const LiveTelemetry = () => {
    const { robotId } = useParams();
    const navigate = useNavigate();
    const socketRef = useRef(null);
    const reconnectRef = useRef(null);
    const logEndRef = useRef(null);

    const [telemetry, setTelemetry] = useState(null);
    const [connected, setConnected] = useState(false);
    const [cmdStatus, setCmdStatus] = useState(null);
    const [logs, setLogs] = useState([]);

    const addLog = (level, msg) => {
        setLogs(prev => {
            const next = [...prev, { id: Date.now() + Math.random(), ts: ts(), level, msg }];
            return next.length > MAX_LOGS ? next.slice(-MAX_LOGS) : next;
        });
    };

    // ── WebSocket ─────────────────────────────────────────────────────────────
    useEffect(() => {
        if (!robotId || robotId === 'undefined') return;
        addLog('SYS', `Connecting to ${robotId}…`);

        const connect = () => {
            // FIXED: Standardized instance definition variable name to 'socket'
            const socket = new WebSocket(`ws://${window.location.hostname}:5000/api/telemetry/ws/${robotId}`);

            socket.onopen = () => {
                setConnected(true);
                addLog('OK', 'Uplink established');
            };

            socket.onmessage = (e) => {
                try {
                    const data = JSON.parse(e.data);
                    if (!data.robot_id || data.robot_id === robotId) {
                        setConnected(true);
                        setTelemetry(prev => ({
                            robot_id: robotId,
                            battery: null, temp: null, cams: null, active: null,
                            ...prev,
                            ...(data.battery !== undefined ? { battery: data.battery } : {}),
                            ...(data.temp !== undefined ? { temp: data.temp } : {}),
                            ...(data.cams !== undefined ? { cams: data.cams } : {}),
                            ...(data.active !== undefined ? { active: data.active } : {}),
                        }));
                        addLog('TEL',
                            `batt=${data.battery ?? '?'}%  temp=${data.temp ?? '?'}°C  cams=${data.cams ?? '?'}  vision=${data.active ? 'ACTIVE' : 'IDLE'}`
                        );
                    }
                } catch { }
            };

            socket.onclose = (e) => {
                setConnected(false);
                addLog('WARN', `Link lost (${e.code}) — retry in 3s`);
                reconnectRef.current = setTimeout(connect, 3000);
            };

            socket.onerror = () => {
                addLog('ERR', 'Socket error');
                socket.close();
            };

            socketRef.current = socket;
        };

        connect();
        return () => {
            if (reconnectRef.current) clearTimeout(reconnectRef.current);
            if (socketRef.current) { socketRef.current.onclose = null; socketRef.current.close(); }
        };
    }, [robotId]);

    // ── Commands ──────────────────────────────────────────────────────────────
    const sendCmd = async (command) => {
        if (!robotId) return;
        setCmdStatus({ cmd: command, state: 'sending' });
        addLog('CMD', `→ ${command}`);

        try {
            const resp = await api.post('/api/telemetry/command', {
                robot_id: robotId,
                command
            });

            setCmdStatus({ cmd: command, state: 'sent' });
            addLog('OK', `${command} acknowledged`);
            setTimeout(() => setCmdStatus(null), 3000);
        } catch (err) {
            setCmdStatus({ cmd: command, state: 'error' });

            const statusText = err.response ? `HTTP ${err.response.status}` : err.message;
            addLog('ERR', `${command} failed — ${statusText}`);
        }
    };

    if (!robotId || robotId === 'undefined') {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 text-gray-900 p-6">
                <ShieldAlert size={48} className="text-red-500 mb-4" strokeWidth={1.5} />
                <h1 className="text-xl font-bold">No Unit Selected</h1>
                <p className="text-gray-400 mt-1 text-sm">Select a robot from the fleet dashboard.</p>
                <button onClick={() => navigate('/')}
                    className="mt-6 bg-gray-900 text-white px-6 py-2.5 text-sm font-semibold rounded-lg hover:bg-gray-700 transition-all">
                    Return to Fleet
                </button>
            </div>
        );
    }

    const batteryNum = telemetry?.battery ?? null;
    const tempNum = telemetry?.temp ?? null;
    const camsNum = telemetry?.cams ?? null;
    const isActive = telemetry?.active ?? null;

    const batteryBar = batteryNum !== null ? batteryNum : 0;
    const batteryColor = batteryNum === null ? 'text-gray-300' : batteryNum > 50 ? 'text-green-600' : batteryNum > 20 ? 'text-amber-500' : 'text-red-500';
    const batteryBg = batteryNum === null ? 'bg-gray-200' : batteryNum > 50 ? 'bg-green-500' : batteryNum > 20 ? 'bg-amber-500' : 'bg-red-500';
    const tempColor = tempNum === null ? 'text-gray-300' : tempNum < 60 ? 'text-blue-600' : tempNum < 80 ? 'text-amber-500' : 'text-red-500';

    const logStyle = (level) => {
        if (level === 'OK') return { dot: 'bg-green-500', text: 'text-green-700', tag: 'bg-green-100 text-green-700' };
        if (level === 'ERR') return { dot: 'bg-red-500', text: 'text-red-600', tag: 'bg-red-100 text-red-600' };
        if (level === 'WARN') return { dot: 'bg-amber-500', text: 'text-amber-700', tag: 'bg-amber-100 text-amber-700' };
        if (level === 'CMD') return { dot: 'bg-blue-500', text: 'text-blue-700', tag: 'bg-blue-100 text-blue-700' };
        if (level === 'TEL') return { dot: 'bg-gray-400', text: 'text-gray-500', tag: 'bg-gray-100 text-gray-500' };
        return { dot: 'bg-gray-300', text: 'text-gray-400', tag: 'bg-gray-100 text-gray-400' };
    };

    return (
        <div className="min-h-screen bg-gray-50">

            {/* ── Top bar ── */}
            <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <button onClick={() => navigate(-1)}
                            className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-all">
                            <ArrowLeft size={18} />
                        </button>
                        <div className="h-5 w-px bg-gray-200" />
                        <div className="flex items-center gap-2.5">
                            {connected
                                ? <Wifi size={15} className="text-green-500" />
                                : <WifiOff size={15} className="text-red-400" />}
                            <div>
                                <p className="text-xs text-gray-400 leading-none mb-0.5">
                                    {connected ? 'Connected' : 'Reconnecting…'}
                                </p>
                                <p className="text-sm font-bold text-gray-900 leading-none">{robotId}</p>
                            </div>
                        </div>
                    </div>

                    <button onClick={() => sendCmd('SHUTDOWN')}
                        className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition-all active:scale-95">
                        <AlertOctagon size={14} />
                        EMERGENCY STOP
                    </button>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 xl:grid-cols-5 gap-5">

                {/* ── LEFT col: metrics + controls ── */}
                <div className="xl:col-span-2 space-y-4">

                    {/* Vision status pill */}
                    <div className={`rounded-xl px-4 py-3 flex items-center gap-3 border
                        ${isActive === true ? 'bg-green-50 border-green-200' :
                            isActive === false ? 'bg-gray-100 border-gray-200' :
                                'bg-white    border-gray-200'}`}>
                        <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0
                            ${isActive === true ? 'bg-green-500 animate-pulse' :
                                isActive === false ? 'bg-gray-400' : 'bg-gray-300'}`} />
                        <div>
                            <p className={`text-xs font-bold ${isActive === true ? 'text-green-700' : isActive === false ? 'text-gray-600' : 'text-gray-400'}`}>
                                {isActive === null ? 'Awaiting telemetry…' : isActive ? 'Vision Engine Active' : 'Vision Engine Idle'}
                            </p>
                            <p className="text-[10px] text-gray-400 mt-0.5">
                                {camsNum === null ? 'No camera data' : `${camsNum} camera${camsNum !== 1 ? 's' : ''} connected`}
                            </p>
                        </div>
                        {isActive === true && (
                            <span className="ml-auto text-[10px] font-bold text-green-600 bg-green-100 px-2 py-0.5 rounded-full">LIVE</span>
                        )}
                    </div>

                    {/* Metric cards */}
                    <div className="grid grid-cols-2 gap-3">

                        {/* Battery */}
                        <div className="bg-white rounded-xl border border-gray-200 p-4">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
                                    <Battery size={13} /> Battery
                                </div>
                                <span className={`text-xs font-bold ${batteryColor}`}>
                                    {batteryNum === null ? '—' : `${batteryNum}%`}
                                </span>
                            </div>
                            <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                                <div className={`h-full rounded-full transition-all duration-700 ${batteryBg}`}
                                    style={{ width: `${batteryBar}%` }} />
                            </div>
                            <p className="text-[10px] text-gray-400 mt-2">
                                {batteryNum === null ? 'No data' : batteryNum > 50 ? 'Nominal' : batteryNum > 20 ? 'Low — charge soon' : 'Critical'}
                            </p>
                        </div>

                        {/* Thermal */}
                        <div className="bg-white rounded-xl border border-gray-200 p-4">
                            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium mb-3">
                                <Thermometer size={13} /> Thermal
                            </div>
                            <p className={`text-2xl font-bold ${tempColor}`}>
                                {tempNum === null ? '—' : `${tempNum}°C`}
                            </p>
                            <p className="text-[10px] text-gray-400 mt-2">
                                {tempNum === null ? 'No data' : tempNum < 60 ? 'Normal' : tempNum < 80 ? 'Elevated' : 'Critical'}
                            </p>
                        </div>

                        {/* Cameras */}
                        <div className="bg-white rounded-xl border border-gray-200 p-4">
                            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium mb-3">
                                <Cpu size={13} /> Cameras
                            </div>
                            <p className="text-2xl font-bold text-blue-600">
                                {camsNum === null ? '—' : camsNum}
                            </p>
                            <p className="text-[10px] text-gray-400 mt-2">
                                {camsNum === null ? 'No data' : camsNum === 0 ? 'No active feeds' : 'Active feeds'}
                            </p>
                        </div>

                        {/* Vision AI */}
                        <div className="bg-white rounded-xl border border-gray-200 p-4">
                            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium mb-3">
                                <Camera size={13} /> Vision AI
                            </div>
                            <p className={`text-2xl font-bold ${isActive === null ? 'text-gray-300' : isActive ? 'text-green-600' : 'text-gray-400'}`}>
                                {isActive === null ? '—' : isActive ? 'LIVE' : 'IDLE'}
                            </p>
                            <p className="text-[10px] text-gray-400 mt-2">
                                {isActive === null ? 'No data' : isActive ? 'Inference running' : 'Engine paused'}
                            </p>
                        </div>
                    </div>

                    {/* Controls */}
                    <div className="bg-white rounded-xl border border-gray-200 p-4">
                        <p className="text-xs font-semibold text-gray-500 mb-3">Mission Controls</p>
                        <div className="space-y-2.5">
                            <div className="grid grid-cols-2 gap-2.5">
                                <button onClick={() => sendCmd('START')}
                                    disabled={isActive === true}
                                    className="flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all active:scale-95
                                        bg-green-500 hover:bg-green-600 text-white
                                        disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-green-500">
                                    <Play size={15} fill="currentColor" strokeWidth={0} />
                                    START
                                </button>
                                <button onClick={() => sendCmd('STOP')}
                                    disabled={isActive === false}
                                    className="flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all active:scale-95
                                        bg-gray-800 hover:bg-gray-900 text-white
                                        disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-gray-800">
                                    <Square size={14} fill="currentColor" strokeWidth={0} />
                                    STOP
                                </button>
                            </div>
                            <button onClick={() => sendCmd('RESTART')}
                                className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all active:scale-95
                                    bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200">
                                <RefreshCw size={14} />
                                RESTART UNIT
                            </button>
                        </div>
                    </div>

                    {/* Command status */}
                    {cmdStatus && (
                        <div className={`rounded-xl px-4 py-3 text-sm font-medium border flex items-center gap-2
                            ${cmdStatus.state === 'sent' ? 'bg-green-50 border-green-200 text-green-700' : ''}
                            ${cmdStatus.state === 'sending' ? 'bg-blue-50  border-blue-200  text-blue-700' : ''}
                            ${cmdStatus.state === 'error' ? 'bg-red-50   border-red-200   text-red-600' : ''}
                        `}>
                            {cmdStatus.state === 'sending' && <><RefreshCw size={13} className="animate-spin" /> Sending {cmdStatus.cmd}…</>}
                            {cmdStatus.state === 'sent' && <>✓ {cmdStatus.cmd} sent to robot</>}
                            {cmdStatus.state === 'error' && <>✗ {cmdStatus.cmd} failed — check connection</>}
                        </div>
                    )}
                </div>

                {/* ── RIGHT col: live log ── */}
                <div className="xl:col-span-3">
                    <div className="bg-white rounded-xl border border-gray-200 flex flex-col" style={{ height: 'calc(100vh - 140px)' }}>

                        {/* Log header */}
                        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
                            <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                                <Terminal size={15} className="text-gray-400" />
                                System Log
                                <span className="text-xs font-normal text-gray-400 ml-1">{logs.length} entries</span>
                            </div>
                            <div className="flex items-center gap-4">
                                <button onClick={() => setLogs([])}
                                    className="text-xs text-gray-300 hover:text-red-500 transition-colors font-medium">
                                    Clear
                                </button>
                            </div>
                        </div>

                        {/* Log entries */}
                        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5">
                            {logs.length === 0 ? (
                                <div className="h-full flex items-center justify-center text-sm text-gray-300">
                                    Waiting for telemetry…
                                </div>
                            ) : logs.map(log => {
                                const s = logStyle(log.level);
                                return (
                                    <div key={log.id} className="flex items-start gap-3 py-1 border-b border-gray-50">
                                        <span className="text-[11px] text-gray-300 whitespace-nowrap mt-0.5 flex-shrink-0 w-20">
                                            {log.ts}
                                        </span>
                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${s.tag}`}>
                                            {log.level}
                                        </span>
                                        <span className={`text-[12px] leading-relaxed ${s.text} font-mono`}>
                                            {log.msg}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Log Footer status strip */}
                        <div className={`px-5 py-2.5 border-t rounded-b-xl flex items-center gap-2 text-xs font-medium
                            ${connected ? 'bg-green-50 border-green-100 text-green-600' : 'bg-red-50 border-red-100 text-red-500'}`}>
                            <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-400'}`} />
                            {connected ? `Live — receiving telemetry from ${robotId}` : 'Disconnected — attempting to reconnect…'}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LiveTelemetry;