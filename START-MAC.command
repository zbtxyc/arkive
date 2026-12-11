#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo "Install Node.js from nodejs.org first, then double-click this again."; read -p "Press Enter"; exit; fi
read -p "Make up a password (8+ characters), then press Enter: " ADMIN_PASSWORD
export ADMIN_PASSWORD
(sleep 3; open http://localhost:3000/admin) &
node server.js
read -p "The store stopped. Press Enter to close."
