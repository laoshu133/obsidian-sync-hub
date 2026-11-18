import type { ExchangeRequest, ExchangeResponse } from "@sync-hub/protocol";

export interface HttpResponse<T> {
  status: number;
  json: T;
  bytes: ArrayBuffer;
}

export type HttpAdapter = (url: string, method: string, body?: string | ArrayBuffer) => Promise<HttpResponse<ExchangeResponse>>;

export class SyncTransport {
  constructor(private readonly http: HttpAdapter) {}

  async exchange(input: ExchangeRequest): Promise<ExchangeResponse> {
    const response = await this.http(`/api/v1/sync/exchange?vault=${encodeURIComponent(input.vault)}`, "POST", JSON.stringify(input));
    if (response.status !== 200) throw new Error(`Sync failed: HTTP ${response.status}`);
    return response.json;
  }
}
