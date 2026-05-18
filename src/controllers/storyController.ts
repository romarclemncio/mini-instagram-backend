import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

export async function createStory(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const file = req.file;

    if (!file) {
      res.status(400).json({ message: 'Image is required' });
      return;
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const story = await prisma.story.create({
      data: {
        imageUrl: `/uploads/${file.filename}`,
        userId,
        expiresAt,
      },
      select: {
        id: true,
        imageUrl: true,
        expiresAt: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.status(201).json(story);
  } catch (error) {
    console.error('Create story error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getStories(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const now = new Date();

    // Get IDs of users the current user follows
    const following = await prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });

    const followingIds = following.map((f) => f.followingId);
    followingIds.push(userId); // Include own stories

    const stories = await prisma.story.findMany({
      where: {
        userId: { in: followingIds },
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        imageUrl: true,
        expiresAt: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });

    // Group stories by user
    const storiesByUser = stories.reduce(
      (acc, story) => {
        const uid = story.user.id;
        if (!acc[uid]) {
          acc[uid] = {
            user: story.user,
            stories: [],
          };
        }
        acc[uid].stories.push(story);
        return acc;
      },
      {} as Record<string, { user: typeof stories[0]['user']; stories: typeof stories }>
    );

    res.json(Object.values(storiesByUser));
  } catch (error) {
    console.error('Get stories error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function deleteStory(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const story = await prisma.story.findUnique({ where: { id } });

    if (!story) {
      res.status(404).json({ message: 'Story not found' });
      return;
    }

    if (story.userId !== userId) {
      res.status(403).json({ message: 'Not authorized to delete this story' });
      return;
    }

    await prisma.story.delete({ where: { id } });

    res.json({ message: 'Story deleted successfully' });
  } catch (error) {
    console.error('Delete story error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}
