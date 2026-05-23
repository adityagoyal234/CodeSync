# Collaborative Code Editor

A browser-based workspace for writing code together in real time. Collaborative Code Editor combines a Monaco-powered editor, shared rooms, file management, chat, cursor presence, version history, and video calling into a single coding surface.

## Overview

The application is designed around temporary collaboration rooms. A participant enters a room name and display name, then joins a shared editor session where code changes, file actions, chat messages, cursor movement, typing state, and call state are synchronized through Socket.IO.

The frontend is a React and Vite app. The backend is an Express server with Socket.IO event handling and Redis-backed socket scaling support.

## Core Capabilities

- Real-time code editing across users in the same room.
- Monaco Editor integration with syntax highlighting and editor completions.
- Multi-file workspace controls for creating, switching, renaming, and deleting files.
- File type detection that maps filenames to supported editor languages.
- Shared language selection and active-file state.
- Room chat with live message delivery.
- Remote cursor indicators and typing presence.
- Undo, redo, checkpoint creation, and version history views.
- Video call panel with camera and microphone controls.
- Participant list, room ID copy action, and leave-room flow.
- Light and dark editor themes.
- Resizable layout with detachable chat.

## User Experience

Collaborative sessions begin from a landing page that collects a room ID and username. Once inside a room, the interface is split into three main areas:

- A sidebar for room details, users, files, language settings, and version controls.
- A central editor area for the active file.
- A chat panel that can stay docked or detach into its own window.

Video calling appears inside the editor workspace so users can communicate while continuing to code.

## Application Structure

```text
backend/
  config/        Server and Redis configuration
  controllers/   Room and video call event logic
  middleware/    Request logging and error handling
  models/        User model
  routes/        HTTP and Socket.IO route registration
  services/      Room and user state services
  utils/         Validation helpers

frontend/vite-project/
  src/
    components/  Editor support UI, chat, file explorer, layout, shared UI
    hooks/       Client-side hooks
    lib/         Shared frontend utilities
    pages/       Landing and fallback pages
    styles/      Shared styles
    utils/       File type detection
```

## Technical Stack

- React
- Vite
- Monaco Editor
- Socket.IO
- Simple Peer / WebRTC
- Express
- Redis Socket.IO adapter
- Tailwind CSS and component utilities

## Runtime Model

The server owns room coordination and broadcasts state changes to connected clients. Socket events cover editor updates, file operations, language changes, chat, cursor presence, room membership, version actions, and video call signaling.

Redis support allows Socket.IO pub/sub coordination when the server is deployed with multiple processes or instances.
