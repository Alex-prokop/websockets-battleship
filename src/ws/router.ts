import type { IncomingWsMessage, OutgoingEnvelope, ClientContext } from './types.js';
import { handleReg } from '../domain/players/handlers.js';

export function routeMessage(
  message: IncomingWsMessage,
  context: ClientContext,
): OutgoingEnvelope[] {
  switch (message.type) {
    case 'reg':
      return handleReg(message, context);

    default:
      return [
        {
          audience: 'personal',
          type: 'error',
          data: {
            message: `Unknown message type: ${message.type}`,
          },
        },
      ];
  }
}
