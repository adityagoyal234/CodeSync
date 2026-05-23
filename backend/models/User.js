class User {
  #isTyping = false;
  #isInCall = false;
  #cameraOn = false;
  #micOn = false;

  constructor(socketId, userName) {
    this.socketId = socketId;
    this.userName = userName;
    this.currentRoom = null;
    this.connectedAt = new Date();
  }

  static fromData(data = {}) {
    const user = new User(data.socketId, data.userName);
    user.currentRoom = data.currentRoom || null;
    user.typing = data.isTyping === true || data.isTyping === 'true';
    user.setCallState(data.isInCall === true || data.isInCall === 'true');
    user.setCameraState(data.cameraOn === true || data.cameraOn === 'true');
    user.setMicrophoneState(data.micOn === true || data.micOn === 'true');
    user.connectedAt = data.connectedAt ? new Date(data.connectedAt) : new Date();
    return user;
  }

  joinRoom(roomId) {
    this.currentRoom = roomId;
    return this;
  }

  leaveRoom() {
    const leftRoom = this.currentRoom;
    this.currentRoom = null;
    return leftRoom;
  }

  getCurrentRoom() {
    return this.currentRoom;
  }

  set typing(status) {
    this.#isTyping = Boolean(status);
  }

  get typing() {
    return this.#isTyping;
  }

  get isInCall() {
    return this.#isInCall;
  }

  get cameraOn() {
    return this.#cameraOn;
  }

  get micOn() {
    return this.#micOn;
  }

  setCallState(status) {
    this.#isInCall = Boolean(status);
    if (!this.#isInCall) {
      this.#cameraOn = false;
      this.#micOn = false;
    }
    return this;
  }

  setCameraState(status) {
    this.#cameraOn = Boolean(status);
    return this;
  }

  setMicrophoneState(status) {
    this.#micOn = Boolean(status);
    return this;
  }

  joinCall() {
    return this.setCallState(true);
  }

  leaveCall() {
    return this.setCallState(false);
  }

  toggleCamera() {
    this.#cameraOn = !this.#cameraOn;
    return this.#cameraOn;
  }

  toggleMicrophone() {
    this.#micOn = !this.#micOn;
    return this.#micOn;
  }

  get info() {
    return {
      socketId: this.socketId,
      userName: this.userName,
      currentRoom: this.currentRoom,
      isTyping: this.typing,
      isInCall: this.isInCall,
      cameraOn: this.cameraOn,
      micOn: this.micOn,
      connectedAt: this.connectedAt
    };
  }

  getInfo() {
    return this.info;
  }

  updateName(newName) {
    this.userName = newName.trim();
    return this.userName;
  }
}

export default User;
