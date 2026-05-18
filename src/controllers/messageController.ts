import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

export async function getConversations(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;

    const participations = await prisma.conversationParticipant.findMany({
      where: { userId },
      include: {
        conversation: {
          include: {
            participants: {
              include: {
                user: {
                  select: {
                    id: true,
                    username: true,
                    fullName: true,
                    avatarUrl: true,
                  },
                },
              },
            },
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: {
                id: true,
                text: true,
                createdAt: true,
                senderId: true,
              },
            },
          },
        },
      },
    });

    const conversations = participations.map((p) => {
      const otherParticipants = p.conversation.participants
        .filter((part) => part.userId !== userId)
        .map((part) => part.user);

      return {
        id: p.conversation.id,
        createdAt: p.conversation.createdAt,
        participants: otherParticipants,
        lastMessage: p.conversation.messages[0] || null,
      };
    });

    // Sort by last message date
    conversations.sort((a, b) => {
      const aDate = a.lastMessage?.createdAt ?? a.createdAt;
      const bDate = b.lastMessage?.createdAt ?? b.createdAt;
      return new Date(bDate).getTime() - new Date(aDate).getTime();
    });

    res.json(conversations);
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function createConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    const currentUserId = req.user!.userId;
    const otherUserId = req.params.userId;

    if (currentUserId === otherUserId) {
      res.status(400).json({ message: 'Cannot create conversation with yourself' });
      return;
    }

    const otherUser = await prisma.user.findUnique({ where: { id: otherUserId } });
    if (!otherUser) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    // Check if conversation already exists between these two users
    const existing = await prisma.conversation.findFirst({
      where: {
        AND: [
          { participants: { some: { userId: currentUserId } } },
          { participants: { some: { userId: otherUserId } } },
        ],
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                fullName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    if (existing) {
      const otherParticipants = existing.participants
        .filter((p) => p.userId !== currentUserId)
        .map((p) => p.user);

      res.json({
        id: existing.id,
        createdAt: existing.createdAt,
        participants: otherParticipants,
        lastMessage: null,
      });
      return;
    }

    const conversation = await prisma.conversation.create({
      data: {
        participants: {
          create: [{ userId: currentUserId }, { userId: otherUserId }],
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                fullName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    const otherParticipants = conversation.participants
      .filter((p) => p.userId !== currentUserId)
      .map((p) => p.user);

    res.status(201).json({
      id: conversation.id,
      createdAt: conversation.createdAt,
      participants: otherParticipants,
      lastMessage: null,
    });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getMessages(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 30;
    const skip = (page - 1) * limit;

    // Verify user is participant
    const participant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: { conversationId: id, userId },
      },
    });

    if (!participant) {
      res.status(403).json({ message: 'Not a participant in this conversation' });
      return;
    }

    const messages = await prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      select: {
        id: true,
        text: true,
        createdAt: true,
        sender: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.json(messages.reverse());
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function sendMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { text } = req.body;

    if (!text || !text.trim()) {
      res.status(400).json({ message: 'Message text is required' });
      return;
    }

    // Verify user is participant
    const participant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: { conversationId: id, userId },
      },
    });

    if (!participant) {
      res.status(403).json({ message: 'Not a participant in this conversation' });
      return;
    }

    const message = await prisma.message.create({
      data: {
        conversationId: id,
        senderId: userId,
        text: text.trim(),
      },
      select: {
        id: true,
        text: true,
        createdAt: true,
        sender: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.status(201).json(message);
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}
