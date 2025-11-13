export interface RoomUser {
  name: string;
  index: string;
}

export interface Room {
  roomId: string;
  roomUsers: RoomUser[];
  status: 'waiting' | 'full' | 'in_game';
  gameId?: string;
}

export class RoomStore {
  private rooms = new Map<string, Room>();
  private nextRoomId = 1;

  createRoom(user: RoomUser): Room {
    const roomId = String(this.nextRoomId++);
    const room: Room = {
      roomId,
      roomUsers: [user],
      status: 'waiting',
    };
    this.rooms.set(roomId, room);
    return room;
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  addUserToRoom(roomId: string, user: RoomUser): Room | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;

    if (room.roomUsers.length >= 2) {
      return room;
    }

    if (!room.roomUsers.find((u) => u.index === user.index)) {
      room.roomUsers.push(user);
    }

    room.status = room.roomUsers.length === 2 ? 'full' : 'waiting';
    return room;
  }

  getWaitingRooms(): Room[] {
    return Array.from(this.rooms.values()).filter(
      (r) => r.status === 'waiting' && r.roomUsers.length === 1,
    );
  }

  removeUserByGlobalIndex(globalIndex: string): void {
    for (const room of this.rooms.values()) {
      const before = room.roomUsers.length;
      room.roomUsers = room.roomUsers.filter((u) => u.index !== globalIndex);
      if (room.roomUsers.length === 0) {
        this.rooms.delete(room.roomId);
      } else if (before !== room.roomUsers.length) {
        room.status = 'waiting';
        room.gameId = undefined;
      }
    }
  }
}

export const roomStore = new RoomStore();
