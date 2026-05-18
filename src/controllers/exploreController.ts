import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

export async function getExplorePosts(req: AuthRequest, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 12;
    const skip = (page - 1) * limit;

    const posts = await prisma.post.findMany({
      where: {
        user: { isPrivate: false },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      select: {
        id: true,
        imageUrl: true,
        caption: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
        _count: {
          select: {
            likes: true,
            comments: true,
          },
        },
        likes: currentUserId
          ? {
              where: { userId: currentUserId },
              select: { id: true },
            }
          : undefined,
      },
    });

    const postsWithLikeStatus = posts.map((post) => ({
      ...post,
      isLiked: currentUserId ? (post.likes?.length ?? 0) > 0 : false,
      likes: undefined,
    }));

    res.json(postsWithLikeStatus);
  } catch (error) {
    console.error('Get explore posts error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}
