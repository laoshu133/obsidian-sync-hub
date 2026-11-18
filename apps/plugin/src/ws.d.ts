declare module "ws" {
  export default class PluginWebSocket extends WebSocket {
    constructor(address: string, protocols: string[], options: { headers: Record<string, string> });
    onmessage: ((event: MessageEvent) => void) | null;
    onclose: (() => void) | null;
  }
}
