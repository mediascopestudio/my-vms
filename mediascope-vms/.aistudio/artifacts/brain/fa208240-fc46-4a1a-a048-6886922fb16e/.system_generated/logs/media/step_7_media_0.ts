import { useMemo, useState } from "react";
import {
  Activity, AlertTriangle, Bell, Bookmark, CalendarDays, Camera, Check,
  ChevronDown, ChevronLeft, ChevronRight, Circle, CircleDot, Clock3,
  Database, Download, Expand, Eye, Film, Filter, Grid2X2, HardDrive,
  Info, Layers, LayoutDashboard, Lock, Maximize2, Menu, MoreHorizontal,
  Pause, Play, Plus, Radio, RefreshCw, Rewind, Search, Settings,
  ShieldCheck, SkipBack, SkipForward, SlidersHorizontal, Square,
  Volume2, Wifi, X, ZoomIn, ZoomOut, PanelLeftClose, PanelRightClose,
  Video, Save, Pencil, Trash2
} from "lucide-react";

type CameraItem = {
  id: number;
  name: string;
  group: string;
  online: boolean;
  recording: boolean;
  model: string;
  address: string;
  scene: string;
};

type WorkspaceTab = { id: number; name: string; cameraIds: number[]; layout: number };

const seedCameras: CameraItem[] = [
  { id: 1, name: "Main Entrance", group: "Building A", online: true, recording: true, model: "Demo camera", address: "Not connected", scene: "entrance" },
  { id: 2, name: "Reception Hall", group: "Building A", online: true, recording: true, model: "Demo camera", address: "Not connected", scene: "reception" },
  { id: 3, name: "Parking Area", group: "Exterior", online: true, recording: true, model: "Demo camera", address: "Not connected", scene: "parking" },
  { id: 4, name: "Warehouse", group: "Building B", online: true, recording: true, model: "Demo camera", address: "Not connected", scene: "warehouse" },
  { id: 5, name: "Office Corridor", group: "Building A", online: false, recording: false, model: "Demo camera", address: "Not connected", scene: "corridor" },
  { id: 6, name: "Loading Bay", group: "Building B", online: true, recording: true, model: "Demo camera", address: "Not connected", scene: "loading" },
  { id: 7, name: "Front Gate", group: "Exterior", online: true, recording: true, model: "Demo camera", address: "Not connected", scene: "gate" },
  { id: 8, name: "Server Room", group: "Building B", online: true, recording: true, model: "Demo camera", address: "Not connected", scene: "server" }
];

const layouts = [1, 2, 4, 6, 9, 16, 25, 36, 64];
const events = [
  { type: "motion", title: "Motion detected", camera: "Main Entrance", time: "2 min ago" },
  { type: "system", title: "Camera connected", camera: "Parking Area", time: "18 min ago" },
  { type: "record", title: "Recording started", camera: "Warehouse", time: "32 min ago" },
  { type: "warning", title: "Connection lost", camera: "Office Corridor", time: "1 hr ago" },
  { type: "motion", title: "Motion detected", camera: "Front Gate", time: "2 hr ago" },
  { type: "motion", title: "Motion detected", camera: "Loading Bay", time: "3 hr ago" }
];

function App() {
  const [cameras, setCameras] = useState(seedCameras);
  const [tabs, setTabs] = useState<WorkspaceTab[]>([
    { id: 1, name: "Live monitoring", cameraIds: [1, 2, 3, 4], layout: 4 },
    { id: 2, name: "Entrance", cameraIds: [1, 7], layout: 4 }
  ]);
  const [activeTabId, setActiveTabId] = useState(1);
  const [selectedId, setSelectedId] = useState(1);
  const [mode, setMode] = useState<"live" | "playback">("live");
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [treeOpen, setTreeOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [rightTab, setRightTab] = useState("Events");
  const [eventFilter, setEventFilter] = useState("All");
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState("Building A");
  const [date, setDate] = useState("2026-12-30");
  const [progress, setProgress] = useState(38);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [dragCameraId, setDragCameraId] = useState<number | null>(null);

  const activeTab = tabs.find(t => t.id === activeTabId) ?? tabs[0];
  const activeIds = activeTab?.cameraIds ?? [];
  const layout = activeTab?.layout ?? 4;
  const current = cameras.find(c => c.id === selectedId) ?? cameras[0];
  const filtered = cameras.filter(c =>
    `${c.name} ${c.group}`.toLowerCase().includes(search.toLowerCase())
  );
  const onlineCount = cameras.filter(c => c.online).length;
  const visibleSlots = useMemo(() => Array.from({ length: layout }, (_, i) => activeIds[i] ?? null), [layout, activeIds]);

  function updateTab(patch: Partial<WorkspaceTab>) {
    setTabs(old => old.map(t => t.id === activeTabId ? { ...t, ...patch } : t));
  }

  function addToWorkspace(id: number, slotIndex?: number) {
    const next = [...activeIds];
    const existing = next.indexOf(id);
    if (slotIndex !== undefined) {
      if (existing >= 0) next[existing] = null as unknown as number;
      next[slotIndex] = id;
    } else if (existing < 0) {
      const empty = next.findIndex(v => !v);
      if (empty >= 0) next[empty] = id;
      else next.push(id);
    }
    updateTab({ cameraIds: next.filter(Boolean) });
    setSelectedId(id);
  }

  function createTab() {
    const id = Date.now();
    setTabs(old => [...old, { id, name: `Workspace ${old.length + 1}`, cameraIds: [], layout: 4 }]);
    setActiveTabId(id);
  }

  function renameTab() {
    const nextName = window.prompt("Name this workspace", activeTab.name);
    if (nextName?.trim()) updateTab({ name: nextName.trim() });
  }

  function saveLayout() {
    const saved = tabs.map(t => t.id === activeTabId ? { ...t, savedAt: new Date().toISOString() } : t);
    try {
      localStorage.setItem("mediascope-workspaces", JSON.stringify(saved));
      setSaveNotice("Workspace saved on this device");
      window.setTimeout(() => setSaveNotice(""), 2600);
    } catch {
      setSaveNotice("Could not save workspace in this browser");
    }
  }

  function addCamera() {
    if (!newName.trim()) return;
    const id = Math.max(0, ...cameras.map(c => c.id)) + 1;
    const item: CameraItem = {
      id, name: newName.trim(), group: newGroup, online: false, recording: false,
      model: "Not identified", address: "Not configured", scene: "new"
    };
    setCameras(old => [...old, item]);
    addToWorkspace(id);
    setNewName("");
    setShowAdd(false);
  }

  function chooseMode(next: "live" | "playback") {
    setMode(next);
    setPlaying(false);
    if (next === "live") setSpeed(1);
  }

  function changeLayout(count: number) {
    updateTab({ layout: count });
    if (activeIds.length > count) updateTab({ cameraIds: activeIds.slice(0, count), layout: count });
  }

  function handleDrop(slotIndex: number) {
    if (dragCameraId !== null) addToWorkspace(dragCameraId, slotIndex);
    setDragCameraId(null);
  }

  const filteredEvents = events.filter(e => eventFilter === "All" || e.type === eventFilter.toLowerCase());

  return (
    <div className={`ms-vms ${fullscreen ? "is-fullscreen" : ""}`}>
      <header className="ms-topbar">
        <div className="ms-brand">
          <button className="icon-btn mobile-menu" onClick={() => setLeftOpen(v => !v)} aria-label="Toggle resources"><Menu size={18}/></button>
          <div className="brand-mark"><Video size={20}/><span/></div>
          <div className="brand-name"><strong>MEDIASCOPE</strong><small>VIDEO INTELLIGENCE</small></div>
          <div className="top-separator"/>
          <button className="server-pill"><span className="status-dot"/> Local server <ChevronDown size={13}/></button>
        </div>

        <nav className="workspace-tabs" aria-label="Workspaces">
          {tabs.map(tab => (
            <button key={tab.id} className={activeTabId === tab.id ? "workspace-tab active" : "workspace-tab"} onClick={() => setActiveTabId(tab.id)}>
              <span className="tab-indicator"/>{tab.name}
            </button>
          ))}
          <button className="new-tab-btn" onClick={createTab} title="Create workspace"><Plus size={16}/></button>
        </nav>

        <div className="top-right">
          <div className="connection-state"><span className="status-dot"/><span>SERVER ONLINE</span></div>
          <button className="icon-btn" title="Notifications" onClick={() => { setRightOpen(true); setRightTab("Events"); }}><Bell size={17}/><i className="notification-dot"/></button>
          <button className="icon-btn" title="Settings"><Settings size={17}/></button>
          <div className="profile-chip">MS</div>
        </div>
      </header>

      <div className="ms-toolbar">
        <div className="mode-switch">
          <button className={mode === "live" ? "mode-btn active" : "mode-btn"} onClick={() => chooseMode("live")}><Radio size={15}/> Live</button>
          <button className={mode === "playback" ? "mode-btn active" : "mode-btn"} onClick={() => chooseMode("playback")}><Film size={15}/> Playback</button>
        </div>
        <div className="toolbar-rule"/>
        <div className="layout-tools">
          <span className="toolbar-label">VIEW</span>
          {layouts.map(n => <button key={n} className={layout === n ? "layout-btn selected" : "layout-btn"} onClick={() => changeLayout(n)} title={`${n} camera layout`}><Grid2X2 size={14}/><span>{n}</span></button>)}
        </div>
        <div className="toolbar-fill"/>
        <button className="toolbar-action" onClick={saveLayout}><Save size={14}/> Save layout</button>
        <button className="toolbar-action" onClick={renameTab}><Pencil size={14}/></button>
        <button className="toolbar-action icon-only" onClick={() => setLeftOpen(v => !v)} title="Show or hide resources"><PanelLeftClose size={15}/></button>
        <button className="toolbar-action icon-only" onClick={() => setRightOpen(v => !v)} title="Show or hide events"><PanelRightClose size={15}/></button>
        <button className="toolbar-action icon-only" onClick={() => setFullscreen(v => !v)} title="Toggle fullscreen"><Maximize2 size={15}/></button>
      </div>

      <div className="ms-main">
        {leftOpen && <aside className="resource-drawer">
          <div className="drawer-heading"><div><span className="eyebrow">DEVICE MANAGEMENT</span><h2>Resources</h2></div><button className="icon-btn subtle" onClick={() => setLeftOpen(false)} title="Hide resources"><PanelLeftClose size={16}/></button></div>
          <div className="resource-search"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find cameras, groups..."/><kbd>⌘ K</kbd></div>
          <div className="resource-scroll">
            <button className="tree-heading" onClick={() => setTreeOpen(v => !v)}><ChevronDown className={treeOpen ? "" : "rotated"} size={14}/><Database size={15}/><strong>MediaScope Server</strong><span className="tree-count">{cameras.length}</span></button>
            {treeOpen && <>
              <div className="tree-subtitle"><HardDrive size={13}/> RECORDERS <span>1</span></div>
              <div className="recorder-line"><span className="tree-branch"/><HardDrive size={14}/><span>Main recorder</span><span className="status-dot"/></div>
              <div className="tree-subtitle camera-subtitle"><Camera size={13}/> CAMERAS <span>{cameras.length}</span></div>
              {filtered.map(cam => (
                <button key={cam.id} className={selectedId === cam.id ? "camera-resource selected" : "camera-resource"}
                  draggable onDragStart={() => setDragCameraId(cam.id)} onDragEnd={() => setDragCameraId(null)}
                  onDoubleClick={() => addToWorkspace(cam.id)} onClick={() => setSelectedId(cam.id)}>
                  <span className={cam.online ? "camera-state online" : "camera-state offline"}/>
                  <Camera size={14}/><span className="camera-resource-name">{cam.name}</span>
                  {cam.recording && <span className="rec-indicator"/>}
                  <span className="camera-resource-menu"><MoreHorizontal size={14}/></span>
                </button>
              ))}
            </>}
            <button className="add-device-link" onClick={() => setShowAdd(true)}><Plus size={14}/> Add device / camera</button>
            <div className="tree-divider"/>
            <div className="tree-section-title">CAMERA GROUPS</div>
            {["Building A", "Building B", "Exterior"].map(group => (
              <button key={group} className="group-resource" onClick={() => setSearch(group)}><Layers size={14}/>{group}<span>{cameras.filter(c => c.group === group).length}</span></button>
            ))}
            <div className="tree-divider"/>
            <div className="tree-section-title">SYSTEM HEALTH</div>
            <div className="health-line"><span className="status-dot"/> Server service <b>Ready</b></div>
            <div className="health-line"><span className="status-dot"/> Database <b>Connected</b></div>
            <div className="health-line"><span className="warning-dot"/> Media engine <b>Not linked</b></div>
          </div>
          <div className="drawer-footer"><span><i className="status-dot"/> {onlineCount} online</span><span>{cameras.length - onlineCount} offline</span></div>
        </aside>}

        <main className="monitor-workspace">
          <div className="workspace-heading">
            <div><span className="eyebrow">MONITORING / {mode.toUpperCase()}</span><h1>{mode === "live" ? activeTab.name : "Recording playback"}</h1></div>
            <div className="workspace-heading-actions">
              <span className="camera-total"><Camera size={14}/>{activeIds.length} in view <span className="muted">/ {cameras.length} devices</span></span>
              <button className="primary-soft-btn" onClick={() => setShowAdd(true)}><Plus size={15}/> Add camera</button>
              <button className="icon-btn bordered" title="Refresh view"><RefreshCw size={15}/></button>
            </div>
          </div>

          <div className={`camera-wall wall-${layout}`}>
            {visibleSlots.map((id, index) => {
              const cam = cameras.find(c => c.id === id);
              return (
                <div key={`${activeTabId}-${index}`} className={`camera-cell ${selectedId === id ? "focused" : ""} ${cam ? "" : "empty-cell"}`}
                  onClick={() => cam && setSelectedId(cam.id)}
                  onDoubleClick={() => cam && setSelectedId(cam.id)}
                  onDragOver={e => e.preventDefault()} onDrop={() => handleDrop(index)}>
                  {cam ? <>
                    <div className={`camera-placeholder scene-${cam.scene}`}>
                      <div className="scene-glow"/><div className="scene-gridlines"/>
                      {cam.online ? <div className="scene-geometry"><span/><span/><span/></div> : <div className="offline-state"><Wifi size={23}/><strong>Signal unavailable</strong><small>Device is offline</small></div>}
                      <div className="camera-cell-top"><span className="live-tag"><i/> {mode === "live" ? "LIVE" : "PLAYBACK"}</span><span className="camera-cell-title">{cam.name}</span><button className="cell-menu" title="Camera options"><MoreHorizontal size={16}/></button></div>
                      <div className="camera-cell-bottom"><span>{cam.group} · CAM {String(cam.id).padStart(2, "0")}</span><span>{cam.online ? (cam.recording ? "● REC" : "CONNECTED") : "OFFLINE"}</span></div>
                      <div className="tile-focus-ring"/>
                    </div>
                  </> : <button className="empty-slot-action" onClick={() => setShowAdd(true)}><span className="empty-plus"><Plus size={19}/></span><strong>Drop a camera here</strong><small>or add a device to this view</small></button>}
                </div>
              );
            })}
          </div>

          <div className="workspace-statusline">
            <span><i className="status-dot"/> {onlineCount} devices online</span><span className="status-divider"/><span><ShieldCheck size={13}/> Local workspace</span><span className="status-spacer"/><span>Double-click a resource to add it to the view</span>
          </div>

          <section className={`playback-dock ${timelineOpen ? "" : "dock-collapsed"}`}>
            <div className="dock-heading">
              <div className="dock-title"><Film size={16}/><strong>{mode === "playback" ? "Playback controls" : "Recording timeline"}</strong><span>{current?.name ?? "Select a camera"}</span></div>
              <div className="dock-actions">
                <label className="date-picker-wrap"><CalendarDays size={14}/><input aria-label="Select playback date" type="date" value={date} onChange={e => setDate(e.target.value)}/></label>
                <button className="icon-btn subtle" title="Export selected range"><Download size={15}/></button>
                <button className="icon-btn subtle" onClick={() => setTimelineOpen(v => !v)} title={timelineOpen ? "Collapse timeline" : "Expand timeline"}>{timelineOpen ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}</button>
              </div>
            </div>
            {timelineOpen && <>
              <div className="timeline-toolbar"><div className="timeline-day"><button className="icon-btn subtle"><ChevronLeft size={14}/></button><strong>{date}</strong><button className="icon-btn subtle"><ChevronRight size={14}/></button></div><div className="timeline-key"><span><i className="key-continuous"/> Continuous</span><span><i className="key-motion"/> Motion</span><span><i className="key-event"/> Events</span></div><div className="timeline-zoom"><button className="icon-btn subtle"><ZoomOut size={14}/></button><span>24 hours</span><button className="icon-btn subtle"><ZoomIn size={14}/></button></div></div>
              <div className="timeline-ruler"><span>00:00</span><span>02:00</span><span>04:00</span><span>06:00</span><span>08:00</span><span>10:00</span><span>12:00</span><span>14:00</span><span>16:00</span><span>18:00</span><span>20:00</span><span>22:00</span><span>24:00</span></div>
              <div className="timeline-tracks">
                <div className="track-label"><Camera size={13}/><span>{current?.name ?? "No camera selected"}</span></div>
                <div className="track-rail" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setProgress(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))); }}>
                  <div className="track-segment seg-one"/><div className="track-segment seg-two"/><div className="track-segment seg-three"/>
                  <div className="motion-marker marker-one"/><div className="motion-marker marker-two"/><div className="motion-marker marker-three"/>
                  <div className="track-playhead" style={{ left: `${progress}%` }}><span/></div>
                </div>
              </div>
              <div className="transport-bar">
                <div className="transport-controls"><button title="Previous event"><SkipBack size={16}/></button><button title="Step backward"><Rewind size={16}/></button><button className="transport-play" onClick={() => setPlaying(v => !v)} title={playing ? "Pause" : "Play"}>{playing ? <Pause size={17}/> : <Play size={17}/>}</button><button title="Step forward"><SkipForward size={16}/></button><button title="Next event"><SkipForward size={16}/></button></div>
                <div className="transport-center"><span>{playing ? "PLAYING" : "PAUSED"}</span><strong>{String(Math.floor(progress * 14.4 / 60)).padStart(2, "0")}:{String(Math.floor(progress * 14.4 % 60)).padStart(2, "0")}:00</strong><select value={speed} onChange={e => setSpeed(Number(e.target.value))}><option value={0.25}>0.25×</option><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option><option value={8}>8×</option><option value={16}>16×</option></select></div>
                <div className="transport-end"><button className="icon-btn subtle" title="Audio"><Volume2 size={15}/></button><button className="icon-btn subtle" title="Bookmark"><Bookmark size={15}/></button><button className="live-return" onClick={() => chooseMode("live")}><CircleDot size={12}/> LIVE</button></div>
              </div>
            </>}
          </section>
          {saveNotice && <div className="save-toast"><Check size={14}/>{saveNotice}</div>}
        </main>

        {rightOpen && <aside className="inspector-drawer">
          <div className="inspector-tabs"><button className={rightTab === "Events" ? "active" : ""} onClick={() => setRightTab("Events")}><Bell size={14}/>Events</button><button className={rightTab === "Info" ? "active" : ""} onClick={() => setRightTab("Info")}><Info size={14}/>Details</button><button className={rightTab === "PTZ" ? "active" : ""} onClick={() => setRightTab("PTZ")}><SlidersHorizontal size={14}/>PTZ</button><button className="icon-btn subtle close-inspector" onClick={() => setRightOpen(false)} title="Hide events"><PanelRightClose size={15}/></button></div>
          {rightTab === "Events" && <div className="inspector-content"><div className="inspector-heading"><div><span className="eyebrow">ACTIVITY STREAM</span><h3>Recent events</h3></div><button className="icon-btn subtle"><Filter size={15}/></button></div><div className="event-filters">{["All", "Motion", "System", "Record", "Warning"].map(f => <button key={f} className={eventFilter === f ? "selected" : ""} onClick={() => setEventFilter(f)}>{f}</button>)}</div>{filteredEvents.map((e, i) => <div className="event-card" key={i}><span className={`event-symbol ${e.type}`}>{e.type === "warning" ? <AlertTriangle size={14}/> : e.type === "system" ? <Wifi size={14}/> : e.type === "record" ? <CircleDot size={14}/> : <Activity size={14}/>}</span><div><strong>{e.title}</strong><span>{e.camera}</span><small>{e.time}</small></div><button className="icon-btn tiny"><MoreHorizontal size={14}/></button></div>)}<button className="all-events-btn">Open event history <ChevronRight size={14}/></button><div className="health-card"><div><span className="status-dot"/><strong>MediaScope Server</strong><span className="health-online">Online</span></div><p>Local development environment</p><div className="health-meter"><span/></div><small>Storage telemetry will appear when the recording service is connected.</small></div></div>}
          {rightTab === "Info" && <div className="inspector-content"><div className="inspector-heading"><div><span className="eyebrow">SELECTED DEVICE</span><h3>Camera details</h3></div></div><div className="device-summary"><div className="device-icon"><Camera size={22}/></div><strong>{current?.name}</strong><span>{current?.group}</span><em className={current?.online ? "device-online" : "device-offline"}><Circle size={7}/>{current?.online ? "Online demo state" : "Offline"}</em></div>{[["Device ID", String(current?.id ?? "—")], ["Address", current?.address ?? "—"], ["Manufacturer", "Not identified"], ["Model", current?.model ?? "—"], ["Protocol", "Not configured"], ["Recording", current?.recording ? "Demo status" : "Not recording"]].map(([k, v]) => <div className="detail-row" key={k}><span>{k}</span><strong>{v}</strong></div>)}</div>}
          {rightTab === "PTZ" && <div className="inspector-content"><div className="inspector-heading"><div><span className="eyebrow">CAMERA MOVEMENT</span><h3>PTZ controls</h3></div><span className="preview-pill">UI preview</span></div><div className="ptz-pad"><button className="ptz-up">↑</button><button className="ptz-left">←</button><span className="ptz-center">◎</span><button className="ptz-right">→</button><button className="ptz-down">↓</button></div><div className="ptz-zoom-row"><button><ZoomOut size={15}/></button><span>Zoom</span><button><ZoomIn size={15}/></button></div><button className="stop-ptz"><Square size={12}/> STOP</button><p className="ptz-note">PTZ controls are a visual preview. Camera movement will be enabled after a compatible device adapter is connected.</p></div>}
        </aside>}
      </div>

      <footer className="ms-statusbar"><span><i className="status-dot"/> SYSTEM READY <b/> Local development preview</span><span><Lock size={11}/> Secure local workspace <b/> MEDIASCOPE VMS · UI PREVIEW</span></footer>

      {showAdd && <div className="modal-backdrop" onClick={() => setShowAdd(false)}><div className="device-modal" onClick={e => e.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">DEVICE SETUP</span><h2>Add camera to workspace</h2><p>This creates a demo entry only; it does not connect to a physical camera.</p></div><button className="icon-btn subtle" onClick={() => setShowAdd(false)}><X size={17}/></button></div><label>Camera name</label><input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Reception entrance"/><label>Camera group</label><select value={newGroup} onChange={e => setNewGroup(e.target.value)}><option>Building A</option><option>Building B</option><option>Exterior</option><option>New group</option></select><div className="modal-actions"><button className="secondary-btn" onClick={() => setShowAdd(false)}>Cancel</button><button className="primary-btn" onClick={addCamera} disabled={!newName.trim()}><Plus size={14}/> Add demo camera</button></div></div></div>}
    </div>
  );
}

export default App;
