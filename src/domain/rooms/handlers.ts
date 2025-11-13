import type { IncomingWsMessage, OutgoingEnvelope, ClientContext } from '../../ws/types.js';
import { roomStore } from './roomStore.js';
import { playerStore } from '../players/playerStore.js';
import { gameStore } from '../games/gameStore.js';

interface AddUserToRoomData {
  indexRoom: string | number;
}

export function handleCreateRoom(
  _message: IncomingWsMessage,
  context: ClientContext,
): OutgoingEnvelope[] {
  if (!context.playerIndex) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'You must be registered before creating a room' },
      },
    ];
  }

  const player = playerStore.getByIndex(String(context.playerIndex));
  if (!player) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Player not found' },
      },
    ];
  }

  roomStore.createRoom({
    name: player.name,
    index: player.index,
  });

  const waitingRooms = roomStore.getWaitingRooms();

  const roomsPayload = waitingRooms.map((room) => ({
    roomId: room.roomId,
    roomUsers: room.roomUsers.map((u) => ({
      name: u.name,
      index: u.index,
    })),
  }));

  const updateRoom: OutgoingEnvelope = {
    audience: 'broadcast',
    type: 'update_room',
    data: roomsPayload,
  };

  return [updateRoom];
}

export function handleAddUserToRoom(
  message: IncomingWsMessage,
  context: ClientContext,
): OutgoingEnvelope[] {
  if (!context.playerIndex) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'You must be registered before joining a room' },
      },
    ];
  }

  let data: AddUserToRoomData;
  try {
    data = JSON.parse(message.data) as AddUserToRoomData;
  } catch {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Invalid add_user_to_room data JSON' },
      },
    ];
  }

  const roomId = String(data.indexRoom);
  const room = roomStore.getRoom(roomId);

  if (!room) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Room not found' },
      },
    ];
  }

  const player = playerStore.getByIndex(String(context.playerIndex));
  if (!player) {
    return [
      {
        audience: 'personal',
        type: 'error',
        data: { message: 'Player not found' },
      },
    ];
  }

  roomStore.addUserToRoom(roomId, {
    name: player.name,
    index: player.index,
  });

  const updatedRoom = roomStore.getRoom(roomId);
  if (!updatedRoom || updatedRoom.roomUsers.length !== 2) {
    const waitingRooms = roomStore.getWaitingRooms();
    const roomsPayload = waitingRooms.map((r) => ({
      roomId: r.roomId,
      roomUsers: r.roomUsers.map((u) => ({
        name: u.name,
        index: u.index,
      })),
    }));

    return [
      {
        audience: 'broadcast',
        type: 'update_room',
        data: roomsPayload,
      },
    ];
  }

  const [user1, user2] = updatedRoom.roomUsers;

  const game = gameStore.createGame(user1.index, user2.index);
  updatedRoom.status = 'in_game';
  updatedRoom.gameId = game.idGame;

  const player1InGame = game.players.find((p) => p.globalPlayerIndex === user1.index)!;
  const player2InGame = game.players.find((p) => p.globalPlayerIndex === user2.index)!;

  const createGameMessages: OutgoingEnvelope[] = [
    {
      audience: 'player',
      targetPlayerIndex: user1.index,
      type: 'create_game',
      data: {
        idGame: game.idGame,
        idPlayer: player1InGame.idPlayer,
      },
    },
    {
      audience: 'player',
      targetPlayerIndex: user2.index,

      type: 'create_game',
      data: {
        idGame: game.idGame,
        idPlayer: player2InGame.idPlayer,
      },
    },
  ];

  const waitingRooms = roomStore.getWaitingRooms();
  const roomsPayload = waitingRooms.map((r) => ({
    roomId: r.roomId,
    roomUsers: r.roomUsers.map((u) => ({
      name: u.name,
      index: u.index,
    })),
  }));

  const updateRoom: OutgoingEnvelope = {
    audience: 'broadcast',
    type: 'update_room',
    data: roomsPayload,
  };

  return [...createGameMessages, updateRoom];
}
