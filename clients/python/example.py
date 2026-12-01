#!/usr/bin/env python3
"""Print a summary of a WiTalk9 base station.

Usage:  python example.py 192.168.0.60
"""
import sys
from witalk import WiTalkBase


def main() -> int:
    host = sys.argv[1] if len(sys.argv) > 1 else "192.168.0.60"
    base = WiTalkBase(host)

    state = base.get_state()
    ip = ".".join(str(x) for x in state.get("network_param", {}).get("ip_addr", []))
    fw = ".".join(str(x) for x in state.get("device_firmware_current_version", []))

    print(f"Device:    {state.get('device_name')}")
    print(f"IP:        {ip}")
    print(f"Firmware:  {fw}")
    print(f"Bluetooth: {'on' if state.get('bluetooth_param', {}).get('blueTooth_state') else 'off'}")
    lp = state.get("line_param", {})
    print(f"Gain:      in={lp.get('input_gain_value')} out={lp.get('output_gain_value')}")

    print("\nPaired headsets:")
    for i, h in enumerate(base.paired_headsets()):
        print(f"  [{i}] {h.get('name') or '(unnamed)':12s} "
              f"chA={h.get('chnnelA')} chB={h.get('chnnelB')} "
              f"leader={'yes' if h.get('leader_sign') else 'no'} "
              f"connected={'yes' if h.get('connect_state') else 'no'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
