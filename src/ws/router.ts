import type { IncomingWsMessage, OutgoingEnvelope, ClientContext } from './types.js';
import { handleReg } from '../domain/players/handlers.js';
import { handleCreateRoom, handleAddUserToRoom } from '../domain/rooms/handlers.js';
import {
  handleAddShips,
  handleAttack,
  handleRandomAttack,
  handleSinglePlay,
} from '../domain/games/handlers.js';

export function routeMessage(
  message: IncomingWsMessage,
  context: ClientContext,
): OutgoingEnvelope[] {
  switch (message.type) {
    case 'reg':
      return handleReg(message, context);

    case 'create_room':
      return handleCreateRoom(message, context);

    case 'add_user_to_room':
      return handleAddUserToRoom(message, context);

    case 'add_ships':
      return handleAddShips(message);

    case 'attack':
      return handleAttack(message);

    case 'randomAttack':
      return handleRandomAttack(message);

    case 'single_play':
      return handleSinglePlay(message, context);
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
