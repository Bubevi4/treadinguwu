#!/bin/sh
# Run ./start.sh to start OpenTraderTerminal.
cd "$(dirname "$0")" && node server.js --open
