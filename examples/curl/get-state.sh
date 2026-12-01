#!/usr/bin/env bash
# Read the full device state. Usage: ./get-state.sh [base-ip]
set -euo pipefail
BASE="${1:-192.168.0.60}"
curl -s "http://${BASE}/cgi-bin/webd.cgi" | { jq . 2>/dev/null || cat; }
