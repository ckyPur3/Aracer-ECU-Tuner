const ARACER_SERVICE_UUID = "0000fff0-0000-1000-8000-00805f9b34fb";
const ARACER_TX_CHAR_UUID = "0000fff1-0000-1000-8000-00805f9b34fb";
const ARACER_RX_CHAR_UUID = "0000fff2-0000-1000-8000-00805f9b34fb";

export type BtStatus = "unavailable" | "idle" | "scanning" | "connected" | "error";

export interface BtDevice {
  name: string;
  id: string;
  gatt?: BluetoothRemoteGATTServer;
  txChar?: BluetoothRemoteGATTCharacteristic;
  rxChar?: BluetoothRemoteGATTCharacteristic;
}

export function isBtAvailable(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

export async function scanAndConnect(
  serviceUuid?: string,
  onData?: (data: DataView) => void,
): Promise<BtDevice> {
  if (!isBtAvailable()) {
    throw new Error("Web Bluetooth is not available in this browser. Use Chrome/Edge on desktop or Android.");
  }

  const uuid = serviceUuid || ARACER_SERVICE_UUID;

  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: [uuid] }],
    optionalServices: [uuid],
  });

  if (!device.gatt) throw new Error("GATT not available on this device.");

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(uuid);

  let txChar: BluetoothRemoteGATTCharacteristic | undefined;
  let rxChar: BluetoothRemoteGATTCharacteristic | undefined;

  try {
    txChar = await service.getCharacteristic(ARACER_TX_CHAR_UUID);
  } catch {
    const chars = await service.getCharacteristics();
    if (chars.length > 0) txChar = chars[0];
  }

  try {
    rxChar = await service.getCharacteristic(ARACER_RX_CHAR_UUID);
  } catch {
    const chars = await service.getCharacteristics();
    if (chars.length > 1) rxChar = chars[1];
    else if (chars.length === 1) rxChar = chars[0];
  }

  if (txChar && onData) {
    try {
      await txChar.startNotifications();
      txChar.addEventListener("characteristicvaluechanged", (event: Event) => {
        const target = event.target as BluetoothRemoteGATTCharacteristic;
        if (target.value) onData(target.value);
      });
    } catch {
      // notifications not supported on this char
    }
  }

  return {
    name: device.name || "ARacer Device",
    id: device.id,
    gatt: server,
    txChar,
    rxChar,
  };
}

export async function sendCommand(device: BtDevice, cmd: Uint8Array): Promise<void> {
  if (!device.rxChar) throw new Error("No write characteristic available.");
  await device.rxChar.writeValue(cmd);
}

export function disconnect(device: BtDevice): void {
  if (device.gatt?.connected) {
    device.gatt.disconnect();
  }
}

export function parseAracerFrame(dv: DataView): Record<string, number> | null {
  if (dv.byteLength < 4) return null;

  const parsed: Record<string, number> = {};

  try {
    if (dv.byteLength >= 2) parsed.rpm = dv.getUint16(0, true);
    if (dv.byteLength >= 4) parsed.tps = dv.getUint16(2, true) / 10;
    if (dv.byteLength >= 6) parsed.map = dv.getUint16(4, true) / 10;
    if (dv.byteLength >= 8) parsed.iat = dv.getInt16(6, true) / 10;
    if (dv.byteLength >= 10) parsed.ect = dv.getInt16(8, true) / 10;
    if (dv.byteLength >= 12) parsed.afr = dv.getUint16(10, true) / 1000;
    if (dv.byteLength >= 14) parsed.ign = dv.getInt16(12, true) / 10;
    if (dv.byteLength >= 16) parsed.inj = dv.getUint16(14, true) / 100;
    if (dv.byteLength >= 18) parsed.vbat = dv.getUint16(16, true) / 100;
    if (dv.byteLength >= 19) parsed.gear = dv.getUint8(18);
  } catch {
    return null;
  }

  return parsed;
}
