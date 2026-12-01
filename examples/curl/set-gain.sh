#!/usr/bin/env bash
# Set output (headphone) gain. Usage: ./set-gain.sh <0-100> [base-ip]
set -euo pipefail
GAIN="${1:?usage: set-gain.sh <0-100> [base-ip]}"
BASE="${2:-192.168.0.60}"
curl -s "http://${BASE}/cgi-bin/webd.cgi" \
  -H 'Content-Type: application/json' \
  -d "{\"line_param\":{\"output_gain_value\":${GAIN}}}"
echo
