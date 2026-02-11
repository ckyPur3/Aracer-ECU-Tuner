export type WsStatus = "disconnected" | "connecting" | "connected" | "error";

export interface WifiLink {
  ws: WebSocket;
  status: WsStatus;
  close: () => void;
}

export function connectWs(
  onMessage: (msg: any) => void,
  onStatusChange: (status: WsStatus) => void,
): WifiLink {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const url = `${proto}//${window.location.host}/ws/telemetry`;

  onStatusChange("connecting");
  const ws = new WebSocket(url);

  ws.onopen = () => onStatusChange("connected");
  ws.onclose = () => onStatusChange("disconnected");
  ws.onerror = () => onStatusChange("error");
  ws.onmessage = (ev) => {
    try {
      const parsed = JSON.parse(ev.data);
      onMessage(parsed);
    } catch {
      // ignore non-json
    }
  };

  return {
    ws,
    status: "connecting",
    close: () => ws.close(),
  };
}

export function sendWsMessage(link: WifiLink, payload: Record<string, unknown>): void {
  if (link.ws.readyState === WebSocket.OPEN) {
    link.ws.send(JSON.stringify(payload));
  }
}
