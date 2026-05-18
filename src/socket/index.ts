import { Server as HttpServer } from 'http';
import { Server as SocketServer, Socket } from 'socket.io';
import { verifyToken } from '../utils/jwt';

interface AuthenticatedSocket extends Socket {
  userId?: string;
}

export function initializeSocket(httpServer: HttpServer): SocketServer {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Authentication middleware for socket connections
  io.use((socket: AuthenticatedSocket, next) => {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      const payload = verifyToken(token);
      socket.userId = payload.userId;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.userId!;
    console.log(`User ${userId} connected via socket`);

    // Join user's personal room for notifications
    socket.join(`user:${userId}`);

    // Join conversation rooms
    socket.on('join:conversation', (conversationId: string) => {
      socket.join(`conversation:${conversationId}`);
    });

    socket.on('leave:conversation', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    // Handle new message event
    socket.on('message:send', (data: { conversationId: string; message: unknown }) => {
      // Broadcast to all participants in the conversation
      socket.to(`conversation:${data.conversationId}`).emit('message:new', data.message);
    });

    // Handle typing indicator
    socket.on('typing:start', (data: { conversationId: string; username: string }) => {
      socket.to(`conversation:${data.conversationId}`).emit('typing:start', {
        userId,
        username: data.username,
      });
    });

    socket.on('typing:stop', (data: { conversationId: string }) => {
      socket.to(`conversation:${data.conversationId}`).emit('typing:stop', { userId });
    });

    socket.on('disconnect', () => {
      console.log(`User ${userId} disconnected`);
    });
  });

  return io;
}

// Helper to emit notification to a specific user
export function emitNotification(io: SocketServer, userId: string, notification: unknown): void {
  io.to(`user:${userId}`).emit('notification:new', notification);
}
