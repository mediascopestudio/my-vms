export type StreamProtocol =
  | 'ONVIF'
  | 'RTSP'
  | 'WebRTC'
  | 'HLS'
  | 'MJPEG'
  | 'HTTP';

export type CameraBrand =
  | 'Axis'
  | 'Hikvision'
  | 'Dahua'
  | 'Hanwha Wisenet'
  | 'Bosch'
  | 'Uniview'
  | 'Reolink'
  | 'Honeywell'
  | 'Vivotek'
  | 'Avigilon'
  | 'Pelco'
  | 'i-PRO (Panasonic)'
  | 'Sony'
  | 'Mobotix'
  | 'TP-Link VIGI'
  | 'Tiandy'
  | 'Milesight'
  | 'RTSP Encoder'
  | 'ONVIF Generic'
  | 'NVR / DVR';

export type DeviceType = 'IP Camera' | 'Encoder' | 'NVR' | 'DVR' | 'ONVIF Server' | 'Virtual Camera' | 'I/O Module';

export type UserRole = 'admin' | 'operator' | 'viewer';

export type UserAccessType = 'local' | 'cloud' | 'ldap';

export interface GlobalPermissions {
  viewEventLog: boolean;
  generateEvents: boolean;
  manageUsers: boolean;
  manageDevices: boolean;
}

export type ResourcePermKey =
  | 'viewLive'
  | 'playAudio'
  | 'viewArchive'
  | 'exportArchive'
  | 'viewBookmarks'
  | 'manageBookmarks'
  | 'userInput'
  | 'editSettings';

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  password: string;
  role: UserRole;
  accessType?: UserAccessType;
  enabled?: boolean;
  allowDigestAuth?: boolean;
  permissionGroups?: string[];
  notificationLanguage?: string;
  globalPermissions?: GlobalPermissions;
  resourcePermissions?: Record<string, ResourcePermKey[]>;
  createdAt: string;
}

export interface VmsServer {
  id: string;
  name: string;
  type: 'MediaScope Server' | 'NVR' | 'DVR' | 'Encoder' | 'ONVIF Bridge';
  host: string;
  port: number;
  maxChannels: number;
  brand: CameraBrand;
  online: boolean;
  recordingEnabled: boolean;
  storageTotalGb?: number;
  storageUsedGb?: number;
}

export type ResolutionOption = '3840x2160' | '2560x1440' | '1920x1080' | '1280x720' | '640x480';
export type AspectRatioMode = 'auto' | '16:9' | '4:3' | '1:1' | 'fill';
export type NetworkMode = 'auto' | 'high' | 'medium' | 'low';
export type RecordingMode = 'continuous' | 'motion' | 'ai-events' | 'scheduled' | 'off';
export type ThemeId = 'graphite' | 'midnight' | 'carbon' | 'light';

export interface HotspotItem {
  id: string;
  targetType: 'camera' | 'layout';
  targetId: number;
  label: string;
  xPct: number; // 0..100
  yPct: number; // 0..100
  color: string;
  pointed: boolean;
}

export interface ImageEnhancement {
  enabled: boolean;
  auto: boolean;
  gamma: number; // 0.3..2.5
  blackLevel: number; // 0..0.5
  whiteLevel: number; // 0.5..1.0
}

export interface DewarpConfig {
  enabled: boolean;
  type: 'fisheye' | 'equirectangular';
  mount: 'ceiling' | 'wall' | 'floor';
  projection: 'equidistant' | 'stereographic' | 'equisolid';
  angle: number; // -30..30
  mode: 90 | 180 | 360;
}

export type Media2Mode = 'auto' | 'supported' | 'never';
export type CertValidationLevel = 'disabled' | 'recommended' | 'strict';
export type ServiceState = 'Active' | 'Suspended' | 'Shutdown';

export interface VmsStorageDrive {
  id: string;
  serverId: string;
  path: string;
  role: 'main' | 'backup';
  totalGb: number;
  otherDataGb: number;
  archiveGb: number;
  enabled: boolean;
}

export interface CameraItem {
  id: number;
  name: string;
  group: string;
  serverId: string;
  serverName: string;
  deviceType: DeviceType;
  online: boolean;
  unauthorized?: boolean;
  recording: boolean;
  recordingMode: RecordingMode;
  brand: CameraBrand;
  model: string;
  firmware?: string;
  macAddress?: string;
  logicalId?: number;
  protocol: StreamProtocol;
  address: string;
  subnetMask?: string;
  gateway?: string;
  port: number;
  channel: number;
  streamUrl: string;
  subStreamUrl: string;
  resolution: ResolutionOption;
  subResolution: ResolutionOption;
  codec: 'H.265' | 'H.264';
  fps: number;
  subFps: number;
  imageUrl?: string;
  hasPtz?: boolean;
  audioEnabled?: boolean;
  rotation?: 0 | 90 | 180 | 270;
  motionSensitivity?: number;
  motionGrid?: number[]; // 14x10 = 140 cells (0=mask, 1..9=sensitivity)
  fisheyeDewarp?: boolean;
  dewarp?: DewarpConfig;
  imageEnhancement?: ImageEnhancement;
  hotspotsEnabled?: boolean;
  hotspots?: HotspotItem[];
  media2Mode?: Media2Mode;
  profileGImport?: boolean;
  username?: string;
}

export interface WorkspaceTab {
  id: number;
  name: string;
  cameraIds: number[];
  savedCameraIds: number[];
  ownerId: string;
  createdByRole: UserRole;
  isShared: boolean;
  isLocked: boolean;
  cellSpacing: number; // 0..16 px
  aspectRatio: AspectRatioMode;
  backgroundImage: string;
  backgroundOpacity: number; // 0..1
  soloCameraId?: number | null;
}

export type EventCategory = 'motion' | 'ai' | 'system' | 'record' | 'warning';

export interface VmsEvent {
  id: string;
  type: EventCategory;
  title: string;
  detail: string;
  cameraId: number;
  cameraName: string;
  minuteOfDay: number;
  timestampLabel: string;
  date: string;
}

export interface BookmarkItem {
  id: string;
  title: string;
  note: string;
  cameraId: number;
  cameraName: string;
  date: string;
  minuteOfDay: number;
  durationSec: number;
  tag: string;
}

export type DbEngine = 'PostgreSQL' | 'MySQL' | 'SQLite' | 'MongoDB' | 'Custom REST';

export interface ServerConfig {
  serverName: string;
  apiBaseUrl: string;
  mediaGatewayUrl: string;
  dbEngine: DbEngine;
  dbHost: string;
  dbName: string;
  authToken: string;
  connected: boolean;
  lastCheckedAt: string | null;
}

export interface RecordingConfig {
  defaultStream: 'main' | 'sub' | 'dual';
  mainResolution: ResolutionOption;
  mainFps: number;
  mainBitrateKbps: number;
  subResolution: ResolutionOption;
  subFps: number;
  subBitrateKbps: number;
  codec: 'H.265' | 'H.264';
  mode: RecordingMode;
  retentionDays: number;
  autoOverwrite: boolean;
}

export interface SecuritySettings {
  httpsOnlyCameras: boolean;
  forceEncryptedServers: boolean;
  encryptVideoTraffic: boolean;
  watermarkUsername: boolean;
  enableAuditTrail: boolean;
  limitSessionDuration: boolean;
  sessionDurationValue: number;
  sessionDurationUnit: 'Hour' | 'Day' | 'Month';
  applySessionToCloud: boolean;
  showServersNonPower: boolean;
  archiveEncryption: boolean;
  remoteAccessTool: boolean;
  remoteAccessPowerUsers: boolean;
}

export interface EventRule {
  id: string;
  enabled: boolean;
  event: string;
  source: string;
  action: string;
  target: string;
  comment: string;
}

export type AuditCategory =
  | 'Login/logout'
  | 'Watching live'
  | 'Exporting video'
  | 'Site actions'
  | 'Event Rules'
  | 'User actions'
  | 'Watching archive'
  | 'Camera actions'
  | 'Server actions'
  | 'Email settings';

export interface AuditEntry {
  id: string;
  date: string;
  time: string;
  user: string;
  userIp: string;
  category: AuditCategory;
  activity: string;
  description: string;
  server: string;
  status: 'ok' | 'warn' | 'error';
}

export interface IntegrationPlugin {
  id: string;
  name: string;
  vendor: string;
  category: 'AI Analytics' | 'Maps' | 'Camera Plugin' | 'Access Control';
  enabled: boolean;
  version: string;
  description: string;
  apiEndpoint?: string;
}

export interface UserGroup {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  builtIn: boolean;
}

export interface RoutingEndpoint {
  id: string;
  serverId: string;
  url: string;
  enabled: boolean;
}

export interface LogUnit {
  id: string;
  name: string;
  address?: string;
  kind: 'client' | 'server';
  level: 'Info' | 'Debug' | 'Warning' | 'Error';
}

export interface VmsSettings {
  theme: ThemeId;
  networkMode: NetworkMode;
  adaptiveEnabled: boolean;
  globalAspectRatio: AspectRatioMode;
  showOsd: boolean;
  showInfoHud: boolean;
  showHotspots: boolean;
  showFilmstrip: boolean;
  motionBoxesDefault: boolean;
  autoDiscovery: boolean;
  sendAnonymousStats: boolean;
  allowOptimizeCamera: boolean;
  syncTimeWithInternet: boolean;
  acceptApiIntegrations: boolean;
  serviceState: ServiceState;
  security: SecuritySettings;
  showreelEnabled: boolean;
  showreelIntervalSec: number;
}

export interface PtzState {
  zoom: number; // 1..6
  panX: number; // -100..100
  panY: number; // -100..100
  panDeg?: number; // 0..359
  tiltDeg?: number; // -90..90
}

export interface PtzPreset {
  id?: string;
  slot: number;
  label: string;
  hotkey?: string;
  isHome?: boolean;
  state: PtzState;
}

export type PtzBackendType = 'onvif' | 'native' | 'digital';

export interface PtzCapabilities {
  backend: PtzBackendType;
  label: string;
  supportsPhysical: boolean;
  supportsPanTilt: boolean;
  supportsZoom: boolean;
  supportsContinuousMove: boolean;
  supportsAbsoluteMove: boolean;
  supportsAreaZoom: boolean;
  supportsPresets: boolean;
  supportsTours: boolean;
  supportsFocus: boolean;
  supportsHome: boolean;
  supportsAutoScan: boolean;
  reason: string;
}

export interface PtzTourStop {
  id: string;
  presetId: string;
  dwellSec: number;
}

export interface PtzTour {
  id: string;
  name: string;
  loop: boolean;
  stops: PtzTourStop[];
}

export interface PtzCommandResult {
  ok: boolean;
  backend: PtzBackendType;
  hardwareConfirmed: boolean;
  message: string;
  state?: {
    panDeg?: number;
    tiltDeg?: number;
    zoom?: number;
    touring?: boolean;
  };
}

export type RightPanelTab = 'events' | 'bookmarks' | 'details';

export interface LocalSettings {
  mediaFolders: string[];
  audioInputPrimary: string;
  audioInputSecondary: string;
  muteWhenMicActive: boolean;
  runOnBoot: boolean;
  connectPreviousOnStartup: boolean;
  autoPauseInactive: boolean;
  autoPauseMinutes: number;
  playAudioAllCameras: boolean;
  restoreWindowConfig: boolean;
  allowSleepOnIdle: boolean;
  screenRecFormat: 'WebM' | 'MP4';
  screenRecResolution: 'Native' | '1920x1080' | '1280x720';
  screenRecFps: 15 | 25 | 30;
  hardwareDecode: boolean;
  certValidation: CertValidationLevel;
  showIpInTree: boolean;
}

export interface ExportRequest {
  cameraId: number;
  cameraIds?: number[];
  layoutName?: string;
  date: string;
  startMinute: number;
  endMinute: number;
  playheadMinute?: number;
  initialFormat?: 'MP4' | 'MKV' | 'AVI' | 'WebM' | 'VMS';
}

export interface VmsWatermarkConfig {
  includeTimestamp: boolean;
  includeCamName: boolean;
  watermarkText: string;
  textSize: number;
  textFont: string;
  textColor: string;
  textOpacity: number;
  bgEnabled: boolean;
  bgColor: string;
  bgOpacity: number;
  logoDataUrl?: string;
  logoSize: number;
  logoOpacity: number;
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center' | 'custom';
  textPos?: { xPct: number; yPct: number };
  logoPos?: { xPct: number; yPct: number };
  stampPos?: { xPct: number; yPct: number };
}

export interface VmsRecordingPackage {
  format: 'mediascope-vms-archive';
  version: 1;
  fileName: string;
  outputDirectory: string;
  exportedAt: string;
  layoutName: string;
  date: string;
  startMinute: number;
  endMinute: number;
  playheadMinute: number;
  startTime: string;
  endTime: string;
  cameras: Array<Partial<CameraItem> & { id: number; name: string }>;
  layout: {
    cellSpacing: number;
    aspectRatio: AspectRatioMode;
  };
  overlays: VmsWatermarkConfig;
}

export type ModalType =
  | null
  | 'add-camera'
  | 'add-devices'
  | 'admin'
  | 'about'
  | 'audit-trail'
  | 'bookmark'
  | 'bookmark-log'
  | 'camera-list'
  | 'camera-settings'
  | 'connect-server'
  | 'diagnostics'
  | 'enhancement'
  | 'event-log'
  | 'event-rules'
  | 'export'
  | 'integrations'
  | 'layout-settings'
  | 'local-settings'
  | 'replace-camera'
  | 'save-as';
