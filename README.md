# photobooth-server

Gallery sharing server for the photobooth application. Receives photos from the photobooth, generates thumbnails, and serves an elegant gallery UI where guests can view and download their photos via a share link / QR code.

## Setup

```bash
pnpm install
cp config.example.json config.json
# Edit config.json — set your baseUrl, authToken, etc.
```

## Development

```bash
pnpm dev          # Starts both API server and Vite dev server
pnpm dev:server   # API server only (port 4000)
pnpm dev:client   # Vite dev server only (port 5173)
```

## Production

```bash
pnpm build        # Build the React frontend
pnpm start        # Start the production server
```

## Configuration

| Key | Description | Default |
|-----|-------------|---------|
| `port` | Server port | `4000` |
| `baseUrl` | Public URL for share links | `http://localhost:4000` |
| `uploadsDir` | Directory for uploaded photos | `./uploads` |
| `authToken` | Shared secret for photobooth auth | *(required)* |
| `shareExpiryDays` | Auto-delete shares after N days (0 = never) | `30` |
| `thumbnailMaxDimension` | Max thumbnail dimension in px | `800` |
