// Bridge the shared NIIMBOT protocol driver to Windows GATT.
export function windowsB1Transport(invoke, getSelection, onDisconnect) {
  return {
    async requestDevice() {
      const { id, name } = getSelection();
      if (!id) throw new Error("Scan for and select a B1 first.");
      const device = new EventTarget();
      device.name = name;
      let timer;
      let notify;
      async function poll() {
        try {
          const packets = await invoke("b1_read");
          if (!gatt.connected) return;
          for (const packet of packets) notify?.({ target: { value: new DataView(Uint8Array.from(packet).buffer) } });
          timer = setTimeout(poll, 30);
        } catch {
          if (!gatt.connected) return;
          gatt.connected = false;
          device.dispatchEvent(new Event("gattserverdisconnected"));
          onDisconnect?.();
        }
      }
      const gatt = {
        connected: false,
        async connect() {
          const [write, writeWithoutResponse] = await invoke("b1_open", { id });
          gatt.connected = true;
          return {
            async getPrimaryService() {
              return {
                async getCharacteristic() {
                  return {
                    properties: { write, writeWithoutResponse },
                    async startNotifications() {},
                    addEventListener(_type, listener) { notify = listener; timer = setTimeout(poll, 0); },
                    writeValueWithResponse: bytes => invoke("b1_write", { bytes: Array.from(bytes), acknowledged: true }),
                    writeValueWithoutResponse: bytes => invoke("b1_write", { bytes: Array.from(bytes), acknowledged: false })
                  };
                }
              };
            }
          };
        },
        async disconnect() {
          gatt.connected = false;
          clearTimeout(timer);
          await invoke("b1_close");
        }
      };
      device.gatt = gatt;
      return device;
    }
  };
}
