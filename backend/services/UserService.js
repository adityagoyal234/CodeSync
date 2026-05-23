// User service - Redis-backed user presence and realtime state
import User from '../models/User.js';
import redisClient from '../config/redis.js';

const USER_TTL_SECONDS = 60;
const USER_INDEX_KEY = 'users:index';

const userKey = (socketId) => `user:${socketId}`;

const toRedisHash = (user) => ({
  socketId: user.socketId,
  userName: user.userName,
  currentRoom: user.getCurrentRoom() || '',
  isTyping: String(user.typing),
  isInCall: String(user.isInCall),
  cameraOn: String(user.cameraOn),
  micOn: String(user.micOn),
  connectedAt: user.connectedAt instanceof Date ? user.connectedAt.toISOString() : user.connectedAt
});

const fromRedisHash = (data) => {
  if (!data || Object.keys(data).length === 0) return null;
  return User.fromData({
    ...data,
    currentRoom: data.currentRoom || null
  });
};

class UserService {
  async saveUser(user) {
    await redisClient.hSet(userKey(user.socketId), toRedisHash(user));
    await redisClient.expire(userKey(user.socketId), USER_TTL_SECONDS);
    await redisClient.sAdd(USER_INDEX_KEY, user.socketId);
    return user;
  }

  async touchUser(socketId) {
    const exists = await redisClient.exists(userKey(socketId));
    if (exists) {
      await redisClient.expire(userKey(socketId), USER_TTL_SECONDS);
      return true;
    }
    await redisClient.sRem(USER_INDEX_KEY, socketId);
    return false;
  }

  async createUser(socketId, userName) {
    const user = new User(socketId, userName);
    await this.saveUser(user);
    return user;
  }

  async getUser(socketId, options = {}) {
    const { touch = true } = options;
    const data = await redisClient.hGetAll(userKey(socketId));
    const user = fromRedisHash(data);
    if (!user) {
      await redisClient.sRem(USER_INDEX_KEY, socketId);
      return null;
    }
    if (touch) {
      await redisClient.expire(userKey(socketId), USER_TTL_SECONDS);
    }
    return user;
  }

  async removeUser(socketId) {
    const user = await this.getUser(socketId);
    await redisClient.del(userKey(socketId));
    await redisClient.sRem(USER_INDEX_KEY, socketId);
    return user;
  }

  async updateUserRoom(socketId, roomId) {
    const user = await this.getUser(socketId);
    if (!user) return null;
    user.joinRoom(roomId);
    await this.saveUser(user);
    return user;
  }

  async removeUserFromRoom(socketId) {
    const user = await this.getUser(socketId);
    if (!user) return null;
    const leftRoom = user.leaveRoom();
    await this.saveUser(user);
    return leftRoom;
  }

  async updateUserTyping(socketId, isTyping) {
    const user = await this.getUser(socketId);
    if (!user) return false;
    user.typing = isTyping;
    await this.saveUser(user);
    return user.typing;
  }

  async updateUserCallStatus(socketId, isInCall) {
    const user = await this.getUser(socketId);
    if (!user) return false;
    if (isInCall) {
      user.joinCall();
    } else {
      user.leaveCall();
    }
    await this.saveUser(user);
    return true;
  }

  async toggleUserCamera(socketId) {
    const user = await this.getUser(socketId);
    if (!user) return false;
    const cameraOn = user.toggleCamera();
    await this.saveUser(user);
    return cameraOn;
  }

  async toggleUserMicrophone(socketId) {
    const user = await this.getUser(socketId);
    if (!user) return false;
    const micOn = user.toggleMicrophone();
    await this.saveUser(user);
    return micOn;
  }

  async getUserInfo(socketId) {
    const user = await this.getUser(socketId);
    return user ? user.getInfo() : null;
  }

  async updateUserName(socketId, newName) {
    const user = await this.getUser(socketId);
    if (!user) return null;
    const updatedName = user.updateName(newName);
    await this.saveUser(user);
    return updatedName;
  }

  async getUsersInRoom(roomId) {
    const socketIds = await redisClient.sMembers(`room:${roomId}:users`);
    const users = [];
    const staleSocketIds = [];

    for (const socketId of socketIds) {
      const user = await this.getUser(socketId, { touch: false });
      if (!user || user.getCurrentRoom() !== roomId) {
        staleSocketIds.push(socketId);
      } else {
        users.push(user.getInfo());
      }
    }

    if (staleSocketIds.length > 0) {
      await redisClient.sRem(`room:${roomId}:users`, staleSocketIds);
    }

    return users;
  }

  async getAllUsers() {
    const socketIds = await redisClient.sMembers(USER_INDEX_KEY);
    const users = [];
    const staleSocketIds = [];

    for (const socketId of socketIds) {
      const user = await this.getUser(socketId, { touch: false });
      if (user) {
        users.push(user.getInfo());
      } else {
        staleSocketIds.push(socketId);
      }
    }

    if (staleSocketIds.length > 0) {
      await redisClient.sRem(USER_INDEX_KEY, staleSocketIds);
    }

    return users;
  }

  async getUserStats() {
    const users = await this.getAllUsers();
    return {
      totalUsers: users.length,
      usersInRooms: users.filter((user) => user.currentRoom).length,
      usersInCalls: users.filter((user) => user.isInCall).length
    };
  }
}

export default new UserService();
