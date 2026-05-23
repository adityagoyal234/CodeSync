// Room service - Redis-backed room state and file collaboration data
import redisClient from '../config/redis.js';
import userService from './UserService.js';

const ROOM_INDEX_KEY = 'rooms:index';
const DEFAULT_FILE = 'untitled.js';
const ROOM_IDLE_TTL_SECONDS = 60 * 60;

const keys = (roomId) => ({
  users: `room:${roomId}:users`,
  files: `room:${roomId}:files`,
  activeFile: `room:${roomId}:activeFile`,
  metadata: `room:${roomId}:metadata`,
  messages: `room:${roomId}:messages`
});

const now = () => new Date().toISOString();

const defaultFileData = () => ({
  code: '',
  language: 'javascript',
  lastModified: now(),
  createdBy: 'system'
});

const parseFile = (filename, value, activeFile) => {
  if (!value) return null;
  return {
    filename,
    ...JSON.parse(value),
    isActive: filename === activeFile
  };
};

class RoomService {
  async ensureRoom(roomId) {
    const roomKeys = keys(roomId);
    const exists = await redisClient.exists(roomKeys.metadata);

    if (!exists) {
      await redisClient
        .multi()
        .hSet(roomKeys.metadata, {
          roomId,
          createdAt: now(),
          updatedAt: now()
        })
        .hSet(roomKeys.files, DEFAULT_FILE, JSON.stringify(defaultFileData()))
        .set(roomKeys.activeFile, DEFAULT_FILE)
        .sAdd(ROOM_INDEX_KEY, roomId)
        .exec();
    } else {
      await redisClient.hSet(roomKeys.metadata, 'updatedAt', now());
      await redisClient.sAdd(ROOM_INDEX_KEY, roomId);
    }

    await this.clearRoomExpiry(roomId);
  }

  async clearRoomExpiry(roomId) {
    const roomKeys = keys(roomId);
    await Promise.all([
      redisClient.persist(roomKeys.users),
      redisClient.persist(roomKeys.files),
      redisClient.persist(roomKeys.activeFile),
      redisClient.persist(roomKeys.metadata),
      redisClient.persist(roomKeys.messages)
    ]);
  }

  async expireIdleRoom(roomId) {
    const roomKeys = keys(roomId);
    await Promise.all([
      redisClient.expire(roomKeys.users, ROOM_IDLE_TTL_SECONDS),
      redisClient.expire(roomKeys.files, ROOM_IDLE_TTL_SECONDS),
      redisClient.expire(roomKeys.activeFile, ROOM_IDLE_TTL_SECONDS),
      redisClient.expire(roomKeys.metadata, ROOM_IDLE_TTL_SECONDS),
      redisClient.expire(roomKeys.messages, ROOM_IDLE_TTL_SECONDS)
    ]);
  }

  async pruneStaleUsers(roomId) {
    const roomKeys = keys(roomId);
    const socketIds = await redisClient.sMembers(roomKeys.users);
    const staleSocketIds = [];

    for (const socketId of socketIds) {
      const user = await userService.getUser(socketId, { touch: false });
      if (!user || user.getCurrentRoom() !== roomId) {
        staleSocketIds.push(socketId);
      }
    }

    if (staleSocketIds.length > 0) {
      await redisClient.sRem(roomKeys.users, staleSocketIds);
    }
  }

  async createFileInRoom(roomId, filename, createdBy, code = '', language = 'javascript') {
    await this.ensureRoom(roomId);
    const roomKeys = keys(roomId);
    const exists = await redisClient.hExists(roomKeys.files, filename);

    if (exists) {
      return { success: false, error: 'File already exists' };
    }

    const file = {
      code,
      language,
      lastModified: now(),
      createdBy
    };

    await redisClient
      .multi()
      .hSet(roomKeys.files, filename, JSON.stringify(file))
      .hSet(roomKeys.metadata, 'updatedAt', now())
      .exec();

    return { success: true, file: { filename, ...file, isActive: false } };
  }

  async deleteFileFromRoom(roomId, filename) {
    const roomKeys = keys(roomId);
    const exists = await redisClient.hExists(roomKeys.files, filename);
    if (!exists) return { success: false, error: 'File not found' };

    const fileCount = await redisClient.hLen(roomKeys.files);
    if (fileCount <= 1) {
      return { success: false, error: 'Cannot delete the last file in room' };
    }

    await redisClient.hDel(roomKeys.files, filename);

    const activeFile = await redisClient.get(roomKeys.activeFile);
    if (activeFile === filename) {
      const [nextFile] = await redisClient.hKeys(roomKeys.files);
      await redisClient.set(roomKeys.activeFile, nextFile);
    }

    await redisClient.hSet(roomKeys.metadata, 'updatedAt', now());
    return { success: true };
  }

  async renameFileInRoom(roomId, oldFilename, newFilename) {
    const roomKeys = keys(roomId);
    const oldValue = await redisClient.hGet(roomKeys.files, oldFilename);
    if (!oldValue) return { success: false, error: 'File not found' };

    const newExists = await redisClient.hExists(roomKeys.files, newFilename);
    if (newExists) return { success: false, error: 'File with new name already exists' };

    const fileData = {
      ...JSON.parse(oldValue),
      lastModified: now()
    };

    const activeFile = await redisClient.get(roomKeys.activeFile);
    const transaction = redisClient
      .multi()
      .hDel(roomKeys.files, oldFilename)
      .hSet(roomKeys.files, newFilename, JSON.stringify(fileData))
      .hSet(roomKeys.metadata, 'updatedAt', now());

    if (activeFile === oldFilename) {
      transaction.set(roomKeys.activeFile, newFilename);
    }

    await transaction.exec();
    return { success: true };
  }

  async setActiveFileInRoom(roomId, filename) {
    const roomKeys = keys(roomId);
    const exists = await redisClient.hExists(roomKeys.files, filename);
    if (!exists) return { success: false, error: 'File not found' };

    await redisClient
      .multi()
      .set(roomKeys.activeFile, filename)
      .hSet(roomKeys.metadata, 'updatedAt', now())
      .exec();

    return { success: true };
  }

  async getRoomFiles(roomId) {
    const roomKeys = keys(roomId);
    const [activeFile, fileMap] = await Promise.all([
      redisClient.get(roomKeys.activeFile),
      redisClient.hGetAll(roomKeys.files)
    ]);

    return Object.entries(fileMap)
      .map(([filename, value]) => parseFile(filename, value, activeFile))
      .filter(Boolean)
      .sort((a, b) => a.filename.localeCompare(b.filename));
  }

  async getRoomFile(roomId, filename) {
    const roomKeys = keys(roomId);
    const [activeFile, value] = await Promise.all([
      redisClient.get(roomKeys.activeFile),
      redisClient.hGet(roomKeys.files, filename)
    ]);

    return parseFile(filename, value, activeFile);
  }

  async updateFileCodeInRoom(roomId, filename, code) {
    const roomKeys = keys(roomId);
    const value = await redisClient.hGet(roomKeys.files, filename);
    if (!value) return { success: false, error: 'File not found' };

    const fileData = {
      ...JSON.parse(value),
      code,
      lastModified: now()
    };

    await redisClient
      .multi()
      .hSet(roomKeys.files, filename, JSON.stringify(fileData))
      .hSet(roomKeys.metadata, 'updatedAt', now())
      .exec();

    return { success: true };
  }

  async updateFileLanguageInRoom(roomId, filename, language) {
    const roomKeys = keys(roomId);
    const value = await redisClient.hGet(roomKeys.files, filename);
    if (!value) return { success: false, error: 'File not found' };

    const fileData = {
      ...JSON.parse(value),
      language,
      lastModified: now()
    };

    await redisClient
      .multi()
      .hSet(roomKeys.files, filename, JSON.stringify(fileData))
      .hSet(roomKeys.metadata, 'updatedAt', now())
      .exec();

    return { success: true };
  }

  async addUserToRoom(roomId, socketId) {
    await this.ensureRoom(roomId);
    const roomKeys = keys(roomId);
    await redisClient.sAdd(roomKeys.users, socketId);
    const users = await this.getRoomUsers(roomId);
    return { users };
  }

  async removeUserFromRoom(roomId, socketId) {
    const roomKeys = keys(roomId);
    await redisClient.sRem(roomKeys.users, socketId);
    await this.pruneStaleUsers(roomId);

    const users = await this.getRoomUsers(roomId);
    if (users.length === 0) {
      await this.expireIdleRoom(roomId);
    }

    return { users };
  }

  async updateRoomCode(roomId, code) {
    const activeFile = await redisClient.get(keys(roomId).activeFile);
    if (!activeFile) return null;
    const result = await this.updateFileCodeInRoom(roomId, activeFile, code);
    return result.success ? code : null;
  }

  async updateRoomLanguage(roomId, language) {
    const activeFile = await redisClient.get(keys(roomId).activeFile);
    if (!activeFile) return null;
    const result = await this.updateFileLanguageInRoom(roomId, activeFile, language);
    return result.success ? language : null;
  }

  async addMessageToRoom(roomId, userName, message) {
    if (!(await this.roomExists(roomId))) return null;

    const messageObj = {
      userName,
      message,
      timestamp: now()
    };

    await redisClient
      .multi()
      .rPush(keys(roomId).messages, JSON.stringify(messageObj))
      .lTrim(keys(roomId).messages, -50, -1)
      .exec();

    return messageObj;
  }

  async getRoomUsers(roomId) {
    await this.pruneStaleUsers(roomId);
    const users = await userService.getUsersInRoom(roomId);
    return users
      .map((user) => user.userName)
      .filter((userName, index, userNames) => userNames.indexOf(userName) === index);
  }

  async getRoomInfo(roomId) {
    const roomKeys = keys(roomId);
    const exists = await redisClient.exists(roomKeys.metadata);
    if (!exists) return null;

    const [users, files, activeFile] = await Promise.all([
      this.getRoomUsers(roomId),
      this.getRoomFiles(roomId),
      redisClient.get(roomKeys.activeFile)
    ]);

    const activeFileData = files.find((file) => file.filename === activeFile);

    return {
      roomId,
      users,
      userCount: users.length,
      language: activeFileData ? activeFileData.language : 'javascript',
      activeFile,
      files
    };
  }

  async roomExists(roomId) {
    return Boolean(await redisClient.exists(keys(roomId).metadata));
  }

  async getAllRooms() {
    const roomIds = await redisClient.sMembers(ROOM_INDEX_KEY);
    const activeRoomIds = [];

    for (const roomId of roomIds) {
      if (await this.roomExists(roomId)) {
        activeRoomIds.push(roomId);
      } else {
        await redisClient.sRem(ROOM_INDEX_KEY, roomId);
      }
    }

    return activeRoomIds;
  }

  async getRoomStats() {
    const roomIds = await this.getAllRooms();
    const rooms = [];

    for (const roomId of roomIds) {
      const info = await this.getRoomInfo(roomId);
      if (info) {
        rooms.push({
          roomId,
          userCount: info.userCount,
          language: info.language,
          activeFile: info.activeFile,
          fileCount: info.files.length
        });
      }
    }

    return {
      totalRooms: rooms.length,
      rooms
    };
  }
}

export default new RoomService();
