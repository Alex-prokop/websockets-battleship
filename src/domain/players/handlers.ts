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

  const rawName = typeof regData.name === 'string' ? regData.name.trim() : '';
  const rawPass = typeof regData.password === 'string' ? regData.password : '';

  if (!rawName || !rawPass) {
    return [
      {
        audience: 'personal',
        type: 'reg',
        data: {
          name: rawName,
          index: '',
          error: true,
          errorText: 'Name and password are required',
        },
      },
    ];
  }
  const name = rawName.slice(0, 32);
  const password = rawPass.slice(0, 64);

  const result = playerStore.registerOrLogin(name, password);
  if (!result.error) {
    context.playerIndex = String(result.player.index);
  }

  const personal: OutgoingEnvelope = {
    audience: 'personal',
    type: 'reg',
    data: {
      name: result.player.name,
      index: String(result.player.index),
      error: result.error,
      errorText: result.errorText,
    },
  };

  const broadcast: OutgoingEnvelope = {
    audience: 'broadcast',
    type: 'update_winners',
    data: playerStore.getWinners(),
  };

  return [personal, broadcast];
}
