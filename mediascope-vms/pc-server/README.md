# MediaScope VMS — Local PC Companion Backend

This folder runs on your Windows or Linux PC so **MediaScope VMS** can connect to real IP cameras (Hikvision, Dahua, Axis, Bosch, Hanwha Wisenet, Uniview, Reolink, Honeywell, Vivotek, etc.), NVRs, DVRs, encoders, ONVIF discovery, FFmpeg recording, and your existing PostgreSQL database.

## 1. Prerequisites on your PC
- **Node.js 18+**
- **PostgreSQL** (your existing PC database)
- **FFmpeg** (in system `PATH`, or set `FFMPEG_BIN` in `.env`)
- **go2rtc** (single binary for zero-latency RTSP → WebRTC/HLS streaming)

## 2. Database Setup
1. Copy `.env.example` to `.env` inside `pc-server/`:
   ```bash
   cp .env.example .env
   ```
2. Set `DATABASE_URL` in `.env` to point at your PostgreSQL database, e.g.:
   ```env
   DATABASE_URL=postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/mediascope_vms
   ```
3. Run the schema once:
   ```bash
   psql "$DATABASE_URL" -f schema.sql
   ```

## 3. Start go2rtc (Streaming Gateway)
1. Edit `go2rtc.yaml` and uncomment/add your real camera, NVR, or DVR RTSP URLs.
2. Start it:
   ```bash
   go2rtc -config go2rtc.yaml
   ```

## 4. Start the Companion API Server
- **Windows:** double-click `start-windows.bat` (auto-launches `go2rtc.exe` if present + API server).
- **Linux:** run `chmod +x start-linux.sh && ./start-linux.sh`.
- Or manually:
```bash
cd pc-server
npm install
npm start
```
The server starts on `http://127.0.0.1:8080`. If you build the client UI (`npm run build` in the root folder), `pc-server` serves it automatically from `../dist` on the same port with zero CORS setup.

On first run (if `ADMIN_INITIAL_PASSWORD` is left blank), create your admin account once:
```bash
curl -X POST http://127.0.0.1:8080/api/auth/setup \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"YourStrongPassword123"}'
```

## 5. Connect from MediaScope VMS
- Open MediaScope VMS and log in normally (local mode always works without a server).
- Press **`Ctrl+Shift+C`** (or **Menu → Connect to Server...**).
- Enter Host `127.0.0.1`, Port `8080`, your username/password, click **Test**, then **OK**.

## Included Endpoints
- `GET  /api/health` — connectivity, DB status, and disk stats
- `POST /api/auth/setup` — one-time first-run admin bootstrap
- `POST /api/auth/login` — `scrypt` verified sign-in with brute-force rate limit
- `GET/POST/PUT/DELETE /api/users` — admin user management (never returns password hashes)
- `GET/POST/DELETE /api/cameras` — manage cameras in PostgreSQL
- `GET/POST/PUT/DELETE /api/layouts` — layouts with owner/shared/admin permissions
- `GET/POST/DELETE /api/bookmarks` — timeline bookmarks
- `GET/POST /api/events` — event log entries
- `GET/PUT /api/recording-settings` — recording profile & retention policy
- `POST /api/discover` — real UDP WS-Discovery probe for ONVIF cameras/NVRs/DVRs
- `POST /api/devices/assign-ip` — validated IP assignment endpoint (plug in vendor ONVIF/ISAPI/CGI adapter)
- `GET  /api/servers/health` — real cross-platform CPU %, RAM %, disk space, and uptime
- `GET  /api/recordings/dates?month=YYYY-MM` — dates with footage (green days in calendar)
- `GET  /api/recordings?cameraId=1&date=YYYY-MM-DD` — recorded segments (green/gray timeline)
- `POST /api/recordings/start` & `/stop` — FFmpeg RTSP segment recorder (auto-indexed every 20s)
- `POST /api/export` & `GET /api/exports/:filename` — FFmpeg clip export with watermark/scaling
