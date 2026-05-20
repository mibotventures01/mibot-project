import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Monitor, MousePointer, Eye,
    Maximize2, Minimize2, AlertCircle, ChevronDown, Wifi, WifiOff, Radio
} from 'lucide-react';
import { useRobots } from '../context/RobotContext';

const RemoteAccess = () => {
    const { robotId: paramId } = useParams();
    const navigate = useNavigate();
    const { robots } = useRobots();

    // Show robots that are currently online (is_online=true from telemetry)
    // plus any that have a recent WS heartbeat — same logic as dashboard
    const activeRobots = robots.filter(r => r.is_online === true || r.status === 'Active');

    const [selectedId, setSelectedId] = useState(paramId || '');
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [connected, setConnected] = useState(false);
    const [agentOnline, setAgentOnline] = useState(false);
    const [status, setStatus] = useState('idle');
    const [fps, setFps] = useState(0);
    const [fullscreen, setFullscreen] = useState(false);
    const [controlEnabled, setControlEnabled] = useState(true);

    const wsRef = useRef(null);
    const reconnRef = useRef(null);
    const canvasRef = useRef(null);
    const containerRef = useRef(null);
    const dropdownRef = useRef(null);
    const fpsRef = useRef({ count: 0, last: Date.now() });
    const imgRef = useRef(new window.Image());

    // Close dropdown on outside click
    useEffect(() => {
        const handler = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target))
                setDropdownOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // ── FPS ───────────────────────────────────────────────────────────────────
    const tickFps = useCallback(() => {
        fpsRef.current.count++;
        const now = Date.now();
        const diff = now - fpsRef.current.last;
        if (diff >= 1000) {
            setFps(Math.round(fpsRef.current.count * 1000 / diff));
            fpsRef.current = { count: 0, last: now };
        }
    }, []);

    // ── Draw frame ────────────────────────────────────────────────────────────
    const drawFrame = useCallback((blob) => {
        const url = URL.createObjectURL(blob);
        imgRef.current.onload = () => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            canvas.width = imgRef.current.width;
            canvas.height = imgRef.current.height;
            canvas.getContext('2d').drawImage(imgRef.current, 0, 0);
            URL.revokeObjectURL(url);
            tickFps();
        };
        imgRef.current.src = url;
    }, [tickFps]);

    // ── Connect ───────────────────────────────────────────────────────────────
    const connect = useCallback((rid) => {
        if (!rid) return;
        const id = rid.trim().toUpperCase();
        setStatus('connecting');

        const ws = new WebSocket(`ws://127.0.0.1:8000/api/remote/view/${id}`);
        ws.binaryType = 'blob';

        ws.onopen = () => { setConnected(true); setStatus('waiting'); };

        ws.onmessage = (e) => {
            if (e.data instanceof Blob) {
                setStatus('live');
                setAgentOnline(true);
                drawFrame(e.data);
            } else {
                try {
                    const msg = JSON.parse(e.data);
                    if (msg.status === 'waiting_for_agent') { setStatus('waiting'); setAgentOnline(false); }
                    else if (msg.status === 'ready') { setStatus('live'); setAgentOnline(true); }
                } catch { }
            }
        };

        ws.onclose = () => {
            setConnected(false); setAgentOnline(false); setStatus('error');
            reconnRef.current = setTimeout(() => connect(id), 4000);
        };

        ws.onerror = () => ws.close();
        wsRef.current = ws;
    }, [drawFrame]);

    // ── Disconnect ────────────────────────────────────────────────────────────
    const disconnect = useCallback(() => {
        if (reconnRef.current) clearTimeout(reconnRef.current);
        if (wsRef.current) { wsRef.current.onclose = null; wsRef.current.close(); }
        wsRef.current = null;
        setConnected(false); setAgentOnline(false); setStatus('idle'); setFps(0);
        const canvas = canvasRef.current;
        if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    }, []);

    useEffect(() => {
        if (paramId) { setSelectedId(paramId); connect(paramId); }
        return () => disconnect();
    }, []);

    // ── Mouse ─────────────────────────────────────────────────────────────────
    const sendEvent = useCallback((payload) => {
        if (!controlEnabled || !wsRef.current || wsRef.current.readyState !== 1) return;
        wsRef.current.send(JSON.stringify(payload));
    }, [controlEnabled]);

    const getPos = (e) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0 };
        return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
    };

    const onMouseMove = (e) => sendEvent({ type: 'mousemove', ...getPos(e) });
    const onMouseDown = (e) => { e.preventDefault(); sendEvent({ type: 'mousedown', ...getPos(e), button: e.button === 2 ? 'right' : 'left' }); };
    const onMouseUp = (e) => sendEvent({ type: 'mouseup', ...getPos(e), button: e.button === 2 ? 'right' : 'left' });
    const onDblClick = (e) => sendEvent({ type: 'dblclick', ...getPos(e) });
    const onWheel = (e) => { e.preventDefault(); sendEvent({ type: 'scroll', ...getPos(e), delta: Math.sign(e.deltaY) }); };
    const onContextMenu = (e) => e.preventDefault();

    // ── Keyboard ──────────────────────────────────────────────────────────────
    const KEY_MAP = {
        ' ': 'space', Enter: 'enter', Backspace: 'backspace', Delete: 'delete',
        Escape: 'esc', Tab: 'tab', ArrowUp: 'up', ArrowDown: 'down',
        ArrowLeft: 'left', ArrowRight: 'right',
        Control: 'ctrl', Shift: 'shift', Alt: 'alt', Meta: 'win',
    };

    useEffect(() => {
        const down = (e) => {
            if (!controlEnabled || !agentOnline) return;
            // Block browser shortcuts only when canvas or fullscreen is active
            const isCapturing = document.fullscreenElement || document.activeElement === canvasRef.current;
            const key = KEY_MAP[e.key] || (e.key.length === 1 ? e.key : null);
            if (key && isCapturing) { e.preventDefault(); sendEvent({ type: 'keydown', key }); }
        };
        const up = (e) => {
            if (!controlEnabled || !agentOnline) return;
            const isCapturing = document.fullscreenElement || document.activeElement === canvasRef.current;
            const key = KEY_MAP[e.key] || (e.key.length === 1 ? e.key : null);
            if (key && isCapturing) sendEvent({ type: 'keyup', key });
        };
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
    }, [controlEnabled, agentOnline, sendEvent]);

    // ── Fullscreen + pointer lock ────────────────────────────────────────────
    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            containerRef.current?.requestFullscreen();
            setFullscreen(true);
        } else {
            document.exitFullscreen();
            setFullscreen(false);
        }
    };

    // Sync fullscreen state if user presses Escape
    useEffect(() => {
        const handler = () => setFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', handler);
        return () => document.removeEventListener('fullscreenchange', handler);
    }, []);

    // Click canvas to grab keyboard focus
    const onCanvasClick = (e) => {
        canvasRef.current?.focus();
        sendEvent({ type: 'mousedown', ...getPos(e), button: 'left' });
        setTimeout(() => sendEvent({ type: 'mouseup', ...getPos(e), button: 'left' }), 80);
    };

    const selectedRobot = robots.find(r => r.id === selectedId);

    const statusCfg = {
        idle: { dot: 'bg-gray-300', text: 'text-gray-400', label: 'Not connected' },
        connecting: { dot: 'bg-blue-400 animate-pulse', text: 'text-blue-600', label: 'Connecting…' },
        waiting: { dot: 'bg-amber-400 animate-pulse', text: 'text-amber-600', label: 'Waiting for agent…' },
        live: { dot: 'bg-green-500 animate-pulse', text: 'text-green-600', label: 'Live' },
        error: { dot: 'bg-red-400', text: 'text-red-500', label: 'Reconnecting…' },
    }[status];

    return (
        <div className="min-h-screen bg-gray-50">

            {/* ── Top bar ── */}
            <div className="bg-white border-b border-gray-200 sticky top-0 z-20">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center gap-4">

                    <button onClick={() => navigate(-1)}
                        className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-all flex-shrink-0">
                        <ArrowLeft size={18} />
                    </button>
                    <div className="h-5 w-px bg-gray-200 flex-shrink-0" />

                    <div className="flex items-center gap-2 flex-shrink-0">
                        <Monitor size={15} className="text-gray-400" />
                        <div>
                            <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-widest leading-none">Remote Access</p>
                            <p className="text-sm font-bold text-gray-900 leading-none mt-0.5">
                                {selectedRobot?.name || selectedId || 'No unit selected'}
                            </p>
                        </div>
                    </div>

                    <div className="h-5 w-px bg-gray-200 flex-shrink-0" />

                    {/* ── Robot selector ── */}
                    <div className="relative flex-shrink-0" ref={dropdownRef}>
                        <button
                            onClick={() => !connected && setDropdownOpen(o => !o)}
                            disabled={connected}
                            className={`flex items-center gap-2.5 border rounded-lg px-3.5 py-2 text-sm transition-all min-w-[220px]
                                ${connected
                                    ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                                    : 'bg-white border-gray-200 hover:border-blue-400 text-gray-700 cursor-pointer'
                                }`}>
                            {selectedId ? (
                                <>
                                    <div className="w-2 h-2 rounded-full flex-shrink-0 bg-green-500" />
                                    <span className="font-mono font-medium flex-1 text-left truncate">{selectedId}</span>
                                </>
                            ) : (
                                <>
                                    <div className="w-2 h-2 rounded-full bg-gray-200 flex-shrink-0" />
                                    <span className="text-gray-400 flex-1 text-left">Select robot…</span>
                                </>
                            )}
                            <ChevronDown size={14} className={`text-gray-400 transition-transform flex-shrink-0 ${dropdownOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {dropdownOpen && (
                            <div className="absolute top-full left-0 mt-1.5 w-72 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">
                                <div className="px-3 py-2 border-b border-gray-100 bg-gray-50">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                                        Online Units — {activeRobots.length}
                                    </p>
                                </div>

                                {activeRobots.length === 0 ? (
                                    <div className="px-4 py-6 text-center">
                                        <Radio size={24} className="text-gray-300 mx-auto mb-2" />
                                        <p className="text-sm text-gray-400 font-medium">No online robots</p>
                                        <p className="text-xs text-gray-300 mt-1">Run main.py on a robot first</p>
                                    </div>
                                ) : (
                                    <div className="max-h-64 overflow-y-auto">
                                        {activeRobots.map(robot => (
                                            <button
                                                key={robot.id}
                                                onClick={() => { setSelectedId(robot.id); setDropdownOpen(false); }}
                                                className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-blue-50 transition-all text-left
                                                    ${selectedId === robot.id ? 'bg-blue-50 border-l-2 border-blue-500' : 'border-l-2 border-transparent'}`}>
                                                <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-bold text-gray-900 truncate">
                                                        {robot.name || robot.id}
                                                    </p>
                                                    <p className="text-[11px] text-gray-400 font-mono truncate">{robot.id}</p>
                                                </div>
                                                <div className="text-right flex-shrink-0">
                                                    {robot.ws_battery !== null && (
                                                        <p className={`text-xs font-bold ${robot.ws_battery > 50 ? 'text-green-600' :
                                                                robot.ws_battery > 20 ? 'text-amber-500' : 'text-red-500'
                                                            }`}>{robot.ws_battery}%</p>
                                                    )}
                                                    <p className="text-[10px] text-gray-400">
                                                        {robot.ws_cams ?? 0} cam{robot.ws_cams !== 1 ? 's' : ''}
                                                    </p>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Connect / Disconnect */}
                    {!connected ? (
                        <button
                            onClick={() => selectedId && connect(selectedId)}
                            disabled={!selectedId}
                            className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed
                                text-white px-5 py-2 rounded-lg text-sm font-bold transition-all active:scale-95 flex-shrink-0">
                            Connect
                        </button>
                    ) : (
                        <button
                            onClick={disconnect}
                            className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg text-sm font-bold transition-all active:scale-95 flex-shrink-0">
                            Disconnect
                        </button>
                    )}

                    {/* Spacer */}
                    <div className="flex-1" />

                    {/* Status pill */}
                    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100 border border-gray-200 flex-shrink-0`}>
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${statusCfg.dot}`} />
                        <span className={`text-xs font-bold ${statusCfg.text}`}>{statusCfg.label}</span>
                        {status === 'live' && <span className="text-xs font-mono text-gray-400 ml-1">{fps}fps</span>}
                    </div>

                    {/* Control toggle */}
                    <button
                        onClick={() => setControlEnabled(c => !c)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all flex-shrink-0
                            ${controlEnabled ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-gray-100 border-gray-200 text-gray-500'}`}>
                        {controlEnabled ? <MousePointer size={13} /> : <Eye size={13} />}
                        {controlEnabled ? 'Control' : 'View'}
                    </button>

                    {/* Fullscreen */}
                    <button onClick={toggleFullscreen}
                        className="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-all flex-shrink-0">
                        {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    </button>
                </div>
            </div>

            {/* ── Content ── */}
            <div className="max-w-7xl mx-auto px-6 py-5">
                <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">

                    {/* ── Screen ── */}
                    <div className="xl:col-span-3" ref={containerRef}>
                        <div className={`bg-black overflow-hidden border relative transition-colors
                            ${fullscreen ? 'rounded-none border-none w-screen h-screen fixed inset-0 z-50 flex items-center justify-center' : 'rounded-xl'}
                            ${!fullscreen && status === 'live' ? 'border-green-400/40' : !fullscreen ? 'border-gray-700' : 'border-none'}`}
                            style={{ minHeight: fullscreen ? undefined : '520px' }}>

                            <canvas
                                ref={canvasRef}
                                tabIndex={0}
                                className={`block outline-none ${controlEnabled && status === 'live' ? 'cursor-crosshair' : 'cursor-default'}`}
                                style={{
                                    display: status === 'live' ? 'block' : 'none',
                                    width: fullscreen ? '100vw' : '100%',
                                    height: fullscreen ? '100vh' : 'auto',
                                    objectFit: 'contain',
                                }}
                                onMouseMove={onMouseMove}
                                onMouseDown={onMouseDown}
                                onMouseUp={onMouseUp}
                                onDoubleClick={onDblClick}
                                onWheel={onWheel}
                                onContextMenu={onContextMenu}
                            />

                            {status !== 'live' && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8 select-none">
                                    {status === 'idle' && (
                                        <>
                                            <div className="w-16 h-16 bg-gray-800 rounded-2xl flex items-center justify-center mb-5">
                                                <Monitor size={32} className="text-gray-500" strokeWidth={1.5} />
                                            </div>
                                            <p className="text-gray-300 font-semibold text-base">Select a robot and connect</p>
                                            <p className="text-gray-600 text-sm mt-2">Live remote desktop will appear here</p>
                                        </>
                                    )}
                                    {(status === 'connecting' || status === 'error') && (
                                        <>
                                            <div className="w-10 h-10 border-2 border-gray-600 border-t-blue-400 rounded-full animate-spin mb-5" />
                                            <p className="text-gray-300 text-sm font-semibold">
                                                {status === 'connecting' ? 'Establishing connection…' : 'Connection lost — retrying…'}
                                            </p>
                                        </>
                                    )}
                                    {status === 'waiting' && (
                                        <>
                                            <div className="w-10 h-10 border-2 border-gray-600 border-t-amber-400 rounded-full animate-spin mb-5" />
                                            <p className="text-amber-400 text-sm font-semibold mb-3">Waiting for screen agent on robot…</p>
                                            <div className="bg-gray-800 rounded-lg px-4 py-3 text-left">
                                                <p className="text-gray-500 text-[11px] mb-2 font-mono"># Run on the robot:</p>
                                                <p className="text-green-400 text-xs font-mono">python screen_agent.py</p>
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}

                            {status === 'live' && (
                                <div className="absolute top-3 left-3 flex items-center gap-2 bg-black/60 backdrop-blur-sm px-3 py-1.5 rounded-lg pointer-events-none">
                                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                    <span className="text-white text-[10px] font-bold tracking-widest">LIVE</span>
                                    <span className="text-gray-400 text-[10px] font-mono ml-1">{fps} fps</span>
                                </div>
                            )}

                            {status === 'live' && !controlEnabled && (
                                <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-black/60 backdrop-blur-sm px-3 py-1.5 rounded-lg pointer-events-none">
                                    <Eye size={11} className="text-gray-400" />
                                    <span className="text-gray-400 text-[10px] font-bold">VIEW ONLY</span>
                                </div>
                            )}

                            {/* Fullscreen exit hint */}
                            {fullscreen && (
                                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-black/70 backdrop-blur-sm px-4 py-2 rounded-xl pointer-events-none opacity-60">
                                    <Minimize2 size={12} className="text-gray-400" />
                                    <span className="text-gray-400 text-[10px] font-medium">Press Esc or click ⊠ to exit fullscreen</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── Right panel ── */}
                    <div className="xl:col-span-1 space-y-4">

                        {/* Session info */}
                        <div className="bg-white rounded-xl border border-gray-200 p-4">
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Session</p>
                            <div className="space-y-2.5">
                                {[
                                    ['Unit', selectedRobot?.name || selectedId || '—', false, ''],
                                    ['ID', selectedId || '—', true, ''],
                                    ['Stream', status === 'live' ? 'Active' : status === 'idle' ? 'Idle' : status, false,
                                        status === 'live' ? 'text-green-600 font-bold' : 'text-gray-400'],
                                    ['FPS', status === 'live' ? `${fps}` : '—', true, ''],
                                    ['Mode', controlEnabled ? 'Control' : 'View only', false,
                                        controlEnabled ? 'text-blue-600 font-bold' : 'text-gray-500'],
                                    ['Agent', agentOnline ? 'Online' : 'Offline', false,
                                        agentOnline ? 'text-green-600 font-bold' : 'text-red-500 font-bold'],
                                ].map(([label, value, mono, cls]) => (
                                    <div key={label} className="flex justify-between items-center text-xs">
                                        <span className="text-gray-400">{label}</span>
                                        <span className={`${mono ? 'font-mono' : 'font-medium'} text-gray-700 truncate max-w-[120px] text-right ${cls}`}>
                                            {value}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            {/* Live battery of selected robot */}
                            {selectedRobot?.ws_battery !== null && selectedRobot?.ws_battery !== undefined && (
                                <div className="mt-3 pt-3 border-t border-gray-100">
                                    <div className="flex justify-between text-xs mb-1.5">
                                        <span className="text-gray-400">Battery</span>
                                        <span className={`font-bold ${selectedRobot.ws_battery > 50 ? 'text-green-600' :
                                                selectedRobot.ws_battery > 20 ? 'text-amber-500' : 'text-red-500'
                                            }`}>{selectedRobot.ws_battery}%</span>
                                    </div>
                                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                        <div className={`h-full rounded-full transition-all duration-700 ${selectedRobot.ws_battery > 50 ? 'bg-green-500' :
                                                selectedRobot.ws_battery > 20 ? 'bg-amber-500' : 'bg-red-500'
                                            }`} style={{ width: `${selectedRobot.ws_battery}%` }} />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Controls reference */}
                        <div className="bg-white rounded-xl border border-gray-200 p-4">
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Controls</p>
                            <div className="space-y-2">
                                {[
                                    ['Mouse move', 'Move cursor'],
                                    ['Left click', 'Click'],
                                    ['Right click', 'Context menu'],
                                    ['Double click', 'Open / select'],
                                    ['Scroll', 'Scroll page'],
                                    ['Keyboard', 'Type / shortcuts'],
                                ].map(([k, v]) => (
                                    <div key={k} className="flex justify-between text-xs">
                                        <span className="text-gray-400">{k}</span>
                                        <span className="text-gray-600 font-medium">{v}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Agent setup */}
                        <div className="bg-blue-50 rounded-xl border border-blue-100 p-4">
                            <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-2">Agent Setup</p>
                            <p className="text-[11px] text-blue-500 mb-3 leading-relaxed">
                                Install and run once on the robot:
                            </p>
                            <div className="bg-white border border-blue-100 rounded-lg p-3 space-y-2">
                                <div>
                                    <p className="text-[9px] text-gray-400 uppercase tracking-widest mb-1">Install</p>
                                    <p className="font-mono text-[11px] text-gray-700">pip install pillow pyautogui websockets</p>
                                </div>
                                <div className="border-t border-gray-100 pt-2">
                                    <p className="text-[9px] text-gray-400 uppercase tracking-widest mb-1">Run</p>
                                    <p className="font-mono text-[11px] text-gray-700">python screen_agent.py</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default RemoteAccess;