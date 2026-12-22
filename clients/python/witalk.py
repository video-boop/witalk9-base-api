"""
witalk — a tiny client for the Saramonic WiTalk9 base station HTTP API.

Unofficial. Not affiliated with Saramonic. Use on hardware you own.

The base exposes one primary endpoint, /cgi-bin/webd.cgi:
  * GET  -> full device state (JSON)
  * POST -> merge a partial {domain: {...}} object

Requires: Python 3.8+ and `requests` (pip install requests).
"""

from __future__ import annotations

from typing import Any, Dict, List
import requests


class WiTalkError(RuntimeError):
    pass


class WiTalkBase:
    """Client for a single WiTalk9 base station."""

    def __init__(self, host: str, timeout: float = 5.0, scheme: str = "http") -> None:
        self.base_url = f"{scheme}://{host}"
        self.cgi = f"{self.base_url}/cgi-bin/webd.cgi"
        self.timeout = timeout
        self._session = requests.Session()

    # --- core -------------------------------------------------------------
    def get_state(self) -> Dict[str, Any]:
        """Return the complete device state."""
        r = self._session.get(self.cgi, timeout=self.timeout)
        r.raise_for_status()
        return r.json()

    def post(self, partial: Dict[str, Any]) -> Any:
        """POST a partial state object. Returns parsed JSON if any, else text."""
        r = self._session.post(self.cgi, json=partial, timeout=self.timeout)
        r.raise_for_status()
        try:
            return r.json()
        except ValueError:
            return r.text

    # --- convenience wrappers --------------------------------------------
    def rename(self, name: str) -> Any:
        return self.post({"device_name": name})

    def set_output_gain(self, value: int) -> Any:
        """Headphone/output gain, 0-100."""
        return self.post({"line_param": {"output_gain_value": int(value)}})

    def set_input_gain(self, value: int) -> Any:
        """Mic/input gain, 0-100."""
        return self.post({"line_param": {"input_gain_value": int(value)}})

    def set_usb_out_routing(self, flags: List[bool]) -> Any:
        """Which of 8 channels feed the USB soundcard output."""
        _check8(flags)
        return self.post({"uac_param": {"uac_out_group_flags": list(flags)}})

    def set_usb_in_routing(self, flags: List[bool]) -> Any:
        _check8(flags)
        return self.post({"uac_param": {"uac_in_group_flags": list(flags)}})

    def set_bluetooth(self, enabled: bool, name: str | None = None) -> Any:
        payload: Dict[str, Any] = {"blueTooth_state": 1 if enabled else 0}
        if name is not None:
            payload["bluetooth_name"] = name
        return self.post({"bluetooth_param": payload})

    def locate_headset(self, headset_id: int, on: bool = True, timeout: int = 60) -> Any:
        """Make a headset beep/flash to locate it (on=False stops)."""
        return self.post({"headset_find": {
            "id": int(headset_id),
            "flag": bool(on),  # some firmware ignores 1/0 and needs true/false
            "timeout": int(timeout) if on else 0,
        }})

    def set_credentials(self, username: str, password: str) -> Any:
        """Change the web UI credentials. Note: stored/returned in plaintext."""
        return self.post({"network_param": {"user_name": username, "user_password": password}})

    # --- helpers ----------------------------------------------------------
    def firmware_version(self) -> List[int]:
        return self.get_state().get("device_firmware_current_version", [])

    def headsets(self) -> List[Dict[str, Any]]:
        return self.get_state().get("headset", [])

    def paired_headsets(self) -> List[Dict[str, Any]]:
        return [h for h in self.headsets() if h.get("pair_state") == 1]

    def upload_firmware(self, path: str) -> Any:
        """Upload a firmware/app bundle (multipart field 'myfile').

        The device MD5-verifies the bundle and rolls back on failure. Only use files you
        trust, on hardware you own. This can disrupt the device; use at your own risk.
        """
        with open(path, "rb") as fh:
            r = self._session.post(self.cgi, files={"myfile": fh}, timeout=max(self.timeout, 120))
        r.raise_for_status()
        try:
            return r.json()
        except ValueError:
            return r.text


def _check8(flags: List[bool]) -> None:
    if len(flags) != 8:
        raise WiTalkError("expected a list of 8 booleans (channels 1-8)")
