export interface IncomingWsMessage {
  type: string;
  data: string;
  id: number;
}

export type Audience = 'personal' | 'broadcast' | 'player';

export interface OutgoingEnvelope {
  audience: Audience;
  type: string;
  data: unknown;
  targetPlayerIndex?: string;
}

export interface ClientContext {
  clientId: number;
  playerIndex?: string | number;
}
