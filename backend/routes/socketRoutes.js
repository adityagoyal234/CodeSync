// Socket routes - handles all socket events and delegates to controllers
import RoomController from "../controllers/RoomController.js";
import VideoCallController from "../controllers/VideoCallController.js";

class SocketRoutes {
  constructor() {
    this.roomController = null;
    this.videoCallController = null;
  }
  // Initialize socket event handlers
  initializeSocketHandlers(io) {
    // Initialize controllers with io instance
    this.roomController = new RoomController(io);
    this.videoCallController = new VideoCallController(io);

    io.on("connection", (socket) => {
      console.log("A user connected", socket.id);
      const presenceInterval = setInterval(() => {
        this.roomController.handleHeartbeat(socket).catch((error) => {
          console.error("Presence heartbeat error:", error);
        });
      }, 30000);

      const handleSocketEvent = (eventType, handler) => async (data = {}) => {
        try {
          const result = await handler(data);
          if (!result?.success) {
            console.error(`${eventType} error:`, result?.error);
            socket.emit("error", { type: eventType, message: result?.error || "Unknown error" });
          }
        } catch (error) {
          console.error(`${eventType} error:`, error);
          socket.emit("error", { type: eventType, message: error.message });
        }
      };

      // File management events
      socket.on("createFile", handleSocketEvent("createFile", (data) => this.roomController.handleCreateFile(socket, data)));
      socket.on("deleteFile", handleSocketEvent("deleteFile", (data) => this.roomController.handleDeleteFile(socket, data)));
      socket.on("renameFile", handleSocketEvent("renameFile", (data) => this.roomController.handleRenameFile(socket, data)));
      socket.on("switchFile", handleSocketEvent("switchFile", (data) => this.roomController.handleSwitchFile(socket, data)));
      socket.on("getFiles", handleSocketEvent("getFiles", (data) => this.roomController.handleGetFiles(socket, data)));
      socket.on("fileCodeChange", handleSocketEvent("fileCodeChange", (data) => this.roomController.handleFileCodeChange(socket, data)));
      socket.on("fileLanguageChange", handleSocketEvent("fileLanguageChange", (data) => this.roomController.handleFileLanguageChange(socket, data)));

      socket.on("filenameChange", handleSocketEvent("filenameChange", (data) => this.roomController.handleFilenameChange(socket, data)));

      // Room-related events
      socket.on("join_room", handleSocketEvent("join_room", (data) => this.roomController.handleJoinRoom(socket, data)));
      socket.on("codeChange", handleSocketEvent("codeChange", (data) => this.roomController.handleCodeChange(socket, data)));
      socket.on("languageChange", handleSocketEvent("languageChange", (data) => this.roomController.handleLanguageChange(socket, data)));
      socket.on("leaveRoom", handleSocketEvent("leaveRoom", () => this.roomController.handleLeaveRoom(socket)));
      socket.on("typing", handleSocketEvent("typing", (data) => this.roomController.handleTyping(socket, data)));
      socket.on("stopTyping", handleSocketEvent("stopTyping", (data) => this.roomController.handleStopTyping(socket, data)));
      socket.on("chatMessage", handleSocketEvent("chatMessage", (data) => this.roomController.handleChatMessage(socket, data)));
      socket.on("cursorMove", handleSocketEvent("cursorMove", (data) => this.roomController.handleCursorMove(socket, data)));
      socket.on("cursorClear", handleSocketEvent("cursorClear", (data) => this.roomController.handleCursorClear(socket, data)));
      socket.on("presence:heartbeat", handleSocketEvent("presence:heartbeat", () => this.roomController.handleHeartbeat(socket)));

      // Video call events
      socket.on("join-call", handleSocketEvent("join-call", (data) => this.videoCallController.handleJoinCall(socket, data)));
      socket.on("signal", handleSocketEvent("signal", (data) => this.videoCallController.handleSignal(socket, data)));
      socket.on("leave-call", handleSocketEvent("leave-call", (data) => this.videoCallController.handleLeaveCall(socket, data)));
      socket.on("toggle-camera", handleSocketEvent("toggle-camera", () => this.videoCallController.handleToggleCamera(socket)));
      socket.on("toggle-microphone", handleSocketEvent("toggle-microphone", () => this.videoCallController.handleToggleMicrophone(socket)));

      // Disconnect event
      socket.on("disconnect", async () => {
        clearInterval(presenceInterval);
        const result = await this.roomController.handleDisconnect(socket);
        if (!result.success) console.error("Disconnect error:", result.error);
        console.log("A user disconnected", socket.id);
      });
    });
  }
}

export default new SocketRoutes();
