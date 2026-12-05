#!/bin/zsh
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:$PATH"
cd "/Users/benz/.gemini/antigravity/scratch/vinyl-music-experience" || exit 1

PORT=3456
LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "localhost")

echo "============================================================"
echo "  💿 VINYL – Music Experience"
echo "  • Trên máy Mac (Đầy đủ YouTube): http://localhost:${PORT}"
echo "  • Trên iPhone / iPad cùng Wi-Fi: http://${LAN_IP}:${PORT}"
echo "  • Bản HTML mở trực tiếp:         file:///Users/benz/.gemini/antigravity/scratch/vinyl-music-experience/VINYL.html"
echo "============================================================"

(sleep 1.0 && open "http://localhost:${PORT}") &
python3 server.py ${PORT}
