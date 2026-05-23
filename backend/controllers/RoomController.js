// Room controller - handles room-related socket events and business logic
import roomService from '../services/RoomService.js';
import userService from '../services/UserService.js';
import {
  normalizeFilename,
  normalizeLanguage,
  normalizeMessage,
  normalizeRoomId,
  normalizeUsername
} from '../utils/validation.js';

const invalid = (field) => ({ success: false, error: `Invalid ${field}` });

class RoomController {
  constructor(io) {
    this.io = io;
  }

  async handleCreateFile(socket, { roomId, filename, createdBy, code = '', language = 'javascript' }) {
    try {
      roomId = normalizeRoomId(roomId);
      filename = normalizeFilename(filename);
      createdBy = normalizeUsername(createdBy);
      language = normalizeLanguage(language);
      if (!roomId) return invalid('roomId');
      if (!filename) return invalid('filename');
      if (!createdBy) return invalid('username');
      if (!language) return invalid('language');

      const result = await roomService.createFileInRoom(roomId, filename, createdBy, code, language);
      if (result.success) {
        this.io.in(roomId).emit("fileCreated", { file: result.file, createdBy });
      }
      return result;
    } catch (error) {
      console.error('Error in handleCreateFile:', error);
      return { success: false, error: error.message };
    }
  }

  async handleDeleteFile(socket, { roomId, filename, deletedBy }) {
    try {
      roomId = normalizeRoomId(roomId);
      filename = normalizeFilename(filename);
      if (!roomId) return invalid('roomId');
      if (!filename) return invalid('filename');

      const result = await roomService.deleteFileFromRoom(roomId, filename);
      if (result.success) {
        const roomInfo = await roomService.getRoomInfo(roomId);
        this.io.in(roomId).emit("fileDeleted", {
          filename,
          deletedBy,
          newActiveFile: roomInfo?.activeFile
        });
      }
      return result;
    } catch (error) {
      console.error('Error in handleDeleteFile:', error);
      return { success: false, error: error.message };
    }
  }

  async handleRenameFile(socket, { roomId, oldFilename, newFilename, renamedBy }) {
    try {
      roomId = normalizeRoomId(roomId);
      oldFilename = normalizeFilename(oldFilename);
      newFilename = normalizeFilename(newFilename);
      if (!roomId) return invalid('roomId');
      if (!oldFilename || !newFilename) return invalid('filename');

      const result = await roomService.renameFileInRoom(roomId, oldFilename, newFilename);
      if (result.success) {
        this.io.in(roomId).emit("fileRenamed", { oldFilename, newFilename, renamedBy });
      }
      return result;
    } catch (error) {
      console.error('Error in handleRenameFile:', error);
      return { success: false, error: error.message };
    }
  }

  async handleSwitchFile(socket, { roomId, filename, switchedBy }) {
    try {
      roomId = normalizeRoomId(roomId);
      filename = normalizeFilename(filename);
      if (!roomId) return invalid('roomId');
      if (!filename) return invalid('filename');

      const result = await roomService.setActiveFileInRoom(roomId, filename);
      if (result.success) {
        const file = await roomService.getRoomFile(roomId, filename);
        this.io.in(roomId).emit("activeFileChanged", { filename, file, switchedBy });
        return { success: true, file };
      }
      return result;
    } catch (error) {
      console.error('Error in handleSwitchFile:', error);
      return { success: false, error: error.message };
    }
  }

  async handleGetFiles(socket, { roomId }) {
    try {
      roomId = normalizeRoomId(roomId);
      if (!roomId) return invalid('roomId');
      const files = await roomService.getRoomFiles(roomId);
      const activeFile = (await roomService.getRoomInfo(roomId))?.activeFile;
      socket.emit("filesUpdated", { files, activeFile });
      return { success: true, files };
    } catch (error) {
      console.error('Error in handleGetFiles:', error);
      return { success: false, error: error.message };
    }
  }

  async handleFileCodeChange(socket, { roomId, filename, code }) {
    try {
      roomId = normalizeRoomId(roomId);
      filename = normalizeFilename(filename);
      if (!roomId) return invalid('roomId');
      if (!filename) return invalid('filename');

      const result = await roomService.updateFileCodeInRoom(roomId, filename, String(code ?? ''));
      if (result.success) {
        socket.to(roomId).emit("fileCodeUpdated", { filename, code });
      }
      return result;
    } catch (error) {
      console.error('Error in handleFileCodeChange:', error);
      return { success: false, error: error.message };
    }
  }

  async handleFileLanguageChange(socket, { roomId, filename, language }) {
    try {
      roomId = normalizeRoomId(roomId);
      filename = normalizeFilename(filename);
      language = normalizeLanguage(language);
      if (!roomId) return invalid('roomId');
      if (!filename) return invalid('filename');
      if (!language) return invalid('language');

      const result = await roomService.updateFileLanguageInRoom(roomId, filename, language);
      if (result.success) {
        socket.to(roomId).emit("fileLanguageUpdated", { filename, language });
      }
      return result;
    } catch (error) {
      console.error('Error in handleFileLanguageChange:', error);
      return { success: false, error: error.message };
    }
  }

  async handleFilenameChange(socket, { roomId, oldFilename, newFilename, userName }) {
    try {
      roomId = normalizeRoomId(roomId);
      oldFilename = normalizeFilename(oldFilename);
      newFilename = normalizeFilename(newFilename);
      userName = normalizeUsername(userName);
      if (!roomId) return invalid('roomId');
      if (!oldFilename || !newFilename) return invalid('filename');
      if (!userName) return invalid('username');

      const result = await roomService.renameFileInRoom(roomId, oldFilename, newFilename);
      if (result.success) {
        this.io.in(roomId).emit("filenameChanged", { oldFilename, newFilename, userName });
        const systemMessage = `Filename changed from "${oldFilename}" to "${newFilename}" by ${userName}`;
        this.io.in(roomId).emit("chatMessage", { userName: "System", message: systemMessage });
      }
      return result;
    } catch (error) {
      console.error('Error in handleFilenameChange:', error);
      return { success: false, error: error.message };
    }
  }

  async handleCursorMove(socket, { roomId, filename, position }) {
    try {
      roomId = normalizeRoomId(roomId);
      filename = normalizeFilename(filename);
      if (!roomId) return invalid('roomId');
      if (!filename) return invalid('filename');

      const user = await userService.getUser(socket.id);
      if (user) {
        socket.to(roomId).emit("cursorPosition", {
          roomId,
          filename,
          position,
          userId: socket.id,
          userName: user.userName
        });
      }
      return { success: true };
    } catch (error) {
      console.error('Error in handleCursorMove:', error);
      return { success: false, error: error.message };
    }
  }

  async handleCursorClear(socket, { roomId, userId }) {
    try {
      roomId = normalizeRoomId(roomId);
      if (!roomId) return invalid('roomId');
      socket.to(roomId).emit("cursorCleared", { userId });
      return { success: true };
    } catch (error) {
      console.error('Error in handleCursorClear:', error);
      return { success: false, error: error.message };
    }
  }

  async handleJoinRoom(socket, { roomId, userName }) {
    try {
      roomId = normalizeRoomId(roomId);
      userName = normalizeUsername(userName);
      if (!roomId) return invalid('roomId');
      if (!userName) return invalid('username');

      let user = await userService.getUser(socket.id);
      if (!user) {
        user = await userService.createUser(socket.id, userName);
      } else {
        await userService.updateUserName(socket.id, userName);
      }

      const previousRoom = user.getCurrentRoom();
      if (previousRoom && previousRoom !== roomId) {
        socket.leave(previousRoom);
        const { users } = await roomService.removeUserFromRoom(previousRoom, socket.id);
        this.io.in(previousRoom).emit("userJoined", users);
      }

      socket.join(roomId);
      await userService.updateUserRoom(socket.id, roomId);
      const { users } = await roomService.addUserToRoom(roomId, socket.id);

      this.io.in(roomId).emit("userJoined", users);

      const roomInfo = await roomService.getRoomInfo(roomId);
      if (roomInfo) {
        socket.emit("filesUpdated", { files: roomInfo.files, activeFile: roomInfo.activeFile });
        const activeFileData = await roomService.getRoomFile(roomId, roomInfo.activeFile);
        if (activeFileData) {
          socket.emit("codeUpdated", activeFileData.code);
          socket.emit("languageUpdated", activeFileData.language);
        }
      }

      console.log(`User ${userName} joined room ${roomId}`);
      return { success: true, users };
    } catch (error) {
      console.error('Error in handleJoinRoom:', error);
      return { success: false, error: error.message };
    }
  }

  async handleCodeChange(socket, { roomId, code }) {
    try {
      roomId = normalizeRoomId(roomId);
      if (!roomId) return invalid('roomId');
      const updatedCode = await roomService.updateRoomCode(roomId, String(code ?? ''));
      if (updatedCode !== null) {
        this.io.in(roomId).emit("codeUpdated", code);
        return { success: true };
      }
      return { success: false, error: 'Room not found' };
    } catch (error) {
      console.error('Error in handleCodeChange:', error);
      return { success: false, error: error.message };
    }
  }

  async handleLanguageChange(socket, { roomId, language }) {
    try {
      roomId = normalizeRoomId(roomId);
      language = normalizeLanguage(language);
      if (!roomId) return invalid('roomId');
      if (!language) return invalid('language');
      const updatedLanguage = await roomService.updateRoomLanguage(roomId, language);
      if (updatedLanguage !== null) {
        socket.to(roomId).emit("languageUpdated", language);
        return { success: true };
      }
      return { success: false, error: 'Room not found' };
    } catch (error) {
      console.error('Error in handleLanguageChange:', error);
      return { success: false, error: error.message };
    }
  }

  async handleLeaveRoom(socket) {
    try {
      const user = await userService.getUser(socket.id);
      if (user && user.getCurrentRoom()) {
        const roomId = user.getCurrentRoom();
        const userName = user.userName;

        socket.leave(roomId);
        await userService.removeUserFromRoom(socket.id);
        const { users } = await roomService.removeUserFromRoom(roomId, socket.id);

        socket.to(roomId).emit("userJoined", users);
        console.log(`User ${userName} left room ${roomId}`);
        return { success: true };
      }
      return { success: false, error: 'User not in room' };
    } catch (error) {
      console.error('Error in handleLeaveRoom:', error);
      return { success: false, error: error.message };
    }
  }

  async handleTyping(socket, { roomId, userName, user }) {
    try {
      roomId = normalizeRoomId(roomId);
      const typingUser = normalizeUsername(userName || user);
      if (!roomId) return invalid('roomId');
      if (!typingUser) return invalid('username');

      await userService.updateUserTyping(socket.id, true);
      socket.to(roomId).emit("userTyping", typingUser);
      return { success: true };
    } catch (error) {
      console.error('Error in handleTyping:', error);
      return { success: false, error: error.message };
    }
  }

  async handleStopTyping(socket, { roomId, user }) {
    try {
      roomId = normalizeRoomId(roomId);
      user = normalizeUsername(user);
      if (!roomId) return invalid('roomId');
      if (!user) return invalid('username');

      await userService.updateUserTyping(socket.id, false);
      socket.to(roomId).emit("userStopTyping", { user });
      return { success: true };
    } catch (error) {
      console.error('Error in handleStopTyping:', error);
      return { success: false, error: error.message };
    }
  }

  async handleChatMessage(socket, { roomId, userName, message }) {
    try {
      roomId = normalizeRoomId(roomId);
      userName = normalizeUsername(userName);
      message = normalizeMessage(message);
      if (!roomId) return invalid('roomId');
      if (!userName) return invalid('username');
      if (!message) return invalid('message');

      const messageObj = await roomService.addMessageToRoom(roomId, userName, message);
      if (messageObj) {
        this.io.to(roomId).emit("chatMessage", { userName, message });
        return { success: true, message: messageObj };
      }
      return { success: false, error: 'Room not found' };
    } catch (error) {
      console.error('Error in handleChatMessage:', error);
      return { success: false, error: error.message };
    }
  }

  async handleHeartbeat(socket) {
    try {
      await userService.touchUser(socket.id);
      return { success: true };
    } catch (error) {
      console.error('Error in handleHeartbeat:', error);
      return { success: false, error: error.message };
    }
  }

  async handleDisconnect(socket) {
    try {
      const user = await userService.getUser(socket.id);
      if (user) {
        const roomId = user.getCurrentRoom();
        const userName = user.userName;

        if (roomId) {
          const { users } = await roomService.removeUserFromRoom(roomId, socket.id);
          socket.to(roomId).emit("userJoined", users);
          socket.to(roomId).emit("cursorCleared", { userId: socket.id });
        }

        await userService.removeUser(socket.id);
        console.log(`User ${userName} disconnected`);
      }
      return { success: true };
    } catch (error) {
      console.error('Error in handleDisconnect:', error);
      return { success: false, error: error.message };
    }
  }

  async getRoomInfo(roomId) {
    try {
      const validRoomId = normalizeRoomId(roomId);
      return validRoomId ? await roomService.getRoomInfo(validRoomId) : null;
    } catch (error) {
      console.error('Error in getRoomInfo:', error);
      return null;
    }
  }

  async getRoomStats() {
    try {
      return await roomService.getRoomStats();
    } catch (error) {
      console.error('Error in getRoomStats:', error);
      return null;
    }
  }
}

export default RoomController;
