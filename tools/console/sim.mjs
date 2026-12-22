// A simulated WiTalk9 base for trying the console with no hardware.
// Behaves like the real API for what the console uses: GET returns the full state,
// POST merges a partial object (headset arrays use null for "leave this slot alone").
// Battery and signal drift a little so the meters move.

export class SimBase {
  constructor() {
    this.state = initialState();
    this.tick = 0;
  }

  async getState() {
    this.drift();
    return structuredClone(this.state);
  }

  async post(body) {
    for (const [domain, value] of Object.entries(body)) {
      if (domain === "headset") {
        value.forEach((slot, i) => {
          if (slot) Object.assign(this.state.headset[i], slot);
        });
      } else if (domain === "headset_find") {
        this.state.headset_find.id = value.id;
        this.state.headset_find.flag = !!value.flag;
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        this.state[domain] = {
          ...(this.state[domain] || {}),
          ...structuredClone(value),
        };
      } else {
        this.state[domain] = value;
      }
    }
  }

  drift() {
    this.tick++;
    if (this.tick % 5) return;
    for (const h of this.state.headset) {
      if (h.connect_state !== 1) continue;
      const r = Math.random();
      if (r < 0.3)
        h.signal_rssi = Math.max(
          0,
          Math.min(5, h.signal_rssi + (Math.random() < 0.5 ? -1 : 1)),
        );
      if (h.charge_state === 2 && r > 0.85)
        h.electric_quantity = Math.min(4, h.electric_quantity + 1);
      if (h.charge_state === 2 && h.electric_quantity === 4) h.charge_state = 3;
    }
  }
}

function initialState() {
  const slot = (o) => ({
    role_group_type: 7,
    leader_sign: 0,
    chnnelA: 0,
    chnnelB: 0,
    audio_mode: 2,
    mute_state: 0,
    name: "",
    pair_state: 0,
    connect_state: 0,
    signal_rssi: 0,
    electric_quantity: 0,
    charge_state: 0,
    roam: 0,
    version: [0, 0, 0],
    ...o,
  });
  const on = (o) =>
    slot({ pair_state: 1, connect_state: 1, version: [0, 53, 0], ...o });
  const headset = Array.from({ length: 16 }, () => slot({}));
  headset[0] = on({
    name: "Director",
    role_group_type: 0,
    leader_sign: 1,
    chnnelA: 1,
    chnnelB: 2,
    electric_quantity: 4,
    signal_rssi: 5,
  });
  headset[1] = on({
    name: "Producer",
    role_group_type: 0,
    chnnelB: 2,
    electric_quantity: 3,
    signal_rssi: 4,
  });
  headset[2] = on({
    name: "Switcher",
    role_group_type: 1,
    leader_sign: 1,
    chnnelA: 1,
    chnnelB: 3,
    electric_quantity: 2,
    signal_rssi: 4,
    mute_state: 1,
  });
  headset[3] = on({
    name: "Cam 1",
    role_group_type: 3,
    leader_sign: 1,
    chnnelA: 1,
    chnnelB: 5,
    electric_quantity: 1,
    signal_rssi: 2,
  });
  headset[4] = on({
    name: "Cam 2",
    role_group_type: 3,
    chnnelB: 5,
    electric_quantity: 2,
    charge_state: 2,
    signal_rssi: 3,
  });
  headset[5] = slot({
    name: "Cam 3",
    pair_state: 1,
    role_group_type: 3,
    chnnelB: 5,
    electric_quantity: 4,
    signal_rssi: 5,
  });
  headset[6] = on({
    name: "Audio",
    role_group_type: 4,
    leader_sign: 1,
    chnnelA: 1,
    chnnelB: 6,
    electric_quantity: 4,
    signal_rssi: 1,
  });
  const all = () => Array(8).fill(true);
  return {
    device_name: "WiTalk Base (simulated)",
    device_firmware_current_version: [1, 26, 0],
    network_param: {
      dhcp_state: 0,
      ip_addr: [127, 0, 0, 1],
      user_name: "admin",
      user_password: "sim",
    },
    information_param: { sn: "SIMULATED" },
    line_param: {
      input_gain_value: 60,
      output_gain_value: 55,
      line_in_group_flags: all(),
      line_out_group_flags: all(),
    },
    call_voice: {
      mic_gain_value: 60,
      out_gain_value: 60,
      mic_group_flags: all(),
      hp_group_flags: all(),
    },
    uac_param: {
      uac_in_group_flags: [
        true,
        true,
        false,
        false,
        false,
        false,
        false,
        false,
      ],
      uac_out_group_flags: [true, true, true, false, true, false, false, false],
    },
    role_group_config: [],
    call_ctrl: { broadcast_group: 0, single_device: 0 },
    headset_find: { id: 1, flag: false, timeout: 0 },
    headset,
  };
}
