// Video call controller - handles video call-related socket events
import userService from '../services/UserService.js';
import { normalizeRoomId, normalizeUsername } from '../utils/validation.js';

const invalid = (field) => ({ success: false, error: `Invalid ${field}` });

class VideoCallController {
  async handleJoinCall(socket, { roomId, userName }) {
    try {
      roomId = normalizeRoomId(roomId);
      userName = normalizeUsername(userName);
      if (!roomId) return invalid('roomId');
      if (!userName) return invalid('username');

      const user = await userService.getUser(socket.id);
      if (user) {
        const callRoomId = roomId + "-call";
        socket.join(callRoomId);
        await userService.updateUserCallStatus(socket.id, true);
        socket.to(callRoomId).emit("user-joined-call", { userName, socketId: socket.id });
        console.log(`User ${userName} joined video call in room ${roomId}`);
        return { success: true };
      }
      return { success: false, error: 'User not found' };
    } catch (error) {
      console.error('Error in handleJoinCall:', error);
      return { success: false, error: error.message };
    }
  }

  async handleSignal(socket, { signal, to }) {
    try {
      if (!to || typeof to !== 'string') return invalid('socketId');
      socket.to(to).emit("signal", { signal, from: socket.id });
      return { success: true };
    } catch (error) {
      console.error('Error in handleSignal:', error);
      return { success: false, error: error.message };
    }
  }

  async handleLeaveCall(socket, { roomId }) {
    try {
      roomId = normalizeRoomId(roomId);
      if (!roomId) return invalid('roomId');

      const user = await userService.getUser(socket.id);
      if (user) {
        const callRoomId = roomId + "-call";
        socket.leave(callRoomId);
        await userService.updateUserCallStatus(socket.id, false);
        socket.to(callRoomId).emit("user-left-call", { socketId: socket.id });
        console.log(`User ${user.userName} left video call in room ${roomId}`);
        return { success: true };
      }
      return { success: false, error: 'User not found' };
    } catch (error) {
      console.error('Error in handleLeaveCall:', error);
      return { success: false, error: error.message };
    }
  }

  async handleToggleCamera(socket) {
    try {
      const user = await userService.getUser(socket.id);
      if (user) {
        const cameraOn = await userService.toggleUserCamera(socket.id);
        const roomId = user.getCurrentRoom();

        if (roomId) {
          socket.to(roomId + "-call").emit("camera-toggled", { socketId: socket.id, cameraOn });
        }

        return { success: true, cameraOn };
      }
      return { success: false, error: 'User not found' };
    } catch (error) {
      console.error('Error in handleToggleCamera:', error);
      return { success: false, error: error.message };
    }
  }

  async handleToggleMicrophone(socket) {
    try {
      const user = await userService.getUser(socket.id);
      if (user) {
        const micOn = await userService.toggleUserMicrophone(socket.id);
        const roomId = user.getCurrentRoom();

        if (roomId) {
          socket.to(roomId + "-call").emit("microphone-toggled", { socketId: socket.id, micOn });
        }

        return { success: true, micOn };
      }
      return { success: false, error: 'User not found' };
    } catch (error) {
      console.error('Error in handleToggleMicrophone:', error);
      return { success: false, error: error.message };
    }
  }

  async getCallParticipants(roomId) {
    try {
      const validRoomId = normalizeRoomId(roomId);
      if (!validRoomId) return [];
      const participants = await userService.getUsersInRoom(validRoomId);
      return participants.filter((user) => user.isInCall);
    } catch (error) {
      console.error('Error in getCallParticipants:', error);
      return [];
    }
  }

  async getCallStats() {
    try {
      const stats = await userService.getUserStats();
      return {
        totalUsers: stats.totalUsers,
        usersInCalls: stats.usersInCalls,
        callRooms: stats.usersInCalls > 0 ? Math.ceil(stats.usersInCalls / 2) : 0
      };
    } catch (error) {
      console.error('Error in getCallStats:', error);
      return null;
    }
  }
}

export default VideoCallController;
