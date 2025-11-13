export interface IncomingWsMessage {
  type: string;
  //Todo data приходит как JSON-строка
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
