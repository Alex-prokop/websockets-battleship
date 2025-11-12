import type { IncomingWsMessage, OutgoingEnvelope, ClientContext } from '../../ws/types.js';
import { playerStore } from './playerStore.js';

interface RegRequestData {
  name: string;
  password: string;
}

export function handleReg(message: IncomingWsMessage, context: ClientContext): OutgoingEnvelope[] {
  let regData: RegRequestData;

  try {
    regData = JSON.parse(message.data) as RegRequestData;
  } catch {
    return [
      {
        audience: 'personal',
        type: 'reg',
        data: {
          name: '',
          index: '',
          error: true,
          errorText: 'Invalid reg data JSON',
        },
      },
    ];
  }

  const { name, password } = regData;
  const result = playerStore.registerOrLogin(name, password);

  if (!result.error) {
    context.playerIndex = result.player.index;
  }

  const personal: OutgoingEnvelope = {
    audience: 'personal',
    type: 'reg',
    data: {
      name: result.player.name,
      index: result.player.index,
      error: result.error,
      errorText: result.errorText,
    },
  };

  const winners = playerStore.getWinners();

  const broadcast: OutgoingEnvelope = {
    audience: 'broadcast',
    type: 'update_winners',
    data: winners,
  };

  return [personal, broadcast];
}
