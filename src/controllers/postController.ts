import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

const postSelect = (currentUserId?: string) => ({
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
    : false,
});

export async function createPost(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const { caption } = req.body;
    const file = req.file;

    if (!file) {
      res.status(400).json({ message: 'Image is required' });
      return;
    }

    const post = await prisma.post.create({
      data: {
        imageUrl: `/uploads/${file.filename}`,
        caption: caption || null,
        userId,
      },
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
      },
    });

    res.status(201).json({ ...post, isLiked: false });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getFeed(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;

    // Get IDs of users the current user follows
    const following = await prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });

    const followingIds = following.map((f) => f.followingId);
    // Include own posts in feed
    followingIds.push(userId);

    const posts = await prisma.post.findMany({
      where: { userId: { in: followingIds } },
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
        likes: {
          where: { userId },
          select: { id: true },
        },
      },
    });

    const postsWithLikeStatus = posts.map((post) => ({
      ...post,
      isLiked: post.likes.length > 0,
      likes: undefined,
    }));

    res.json(postsWithLikeStatus);
  } catch (error) {
    console.error('Get feed error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getPost(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const currentUserId = req.user?.userId;

    const post = await prisma.post.findUnique({
      where: { id },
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

    if (!post) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }

    res.json({
      ...post,
      isLiked: currentUserId ? (post.likes?.length ?? 0) > 0 : false,
      likes: undefined,
    });
  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function deletePost(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const userId = req.user!.userId;

    const post = await prisma.post.findUnique({ where: { id } });

    if (!post) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }

    if (post.userId !== userId) {
      res.status(403).json({ message: 'Not authorized to delete this post' });
      return;
    }

    await prisma.post.delete({ where: { id } });

    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getUserPosts(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const currentUserId = req.user?.userId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 12;
    const skip = (page - 1) * limit;

    const posts = await prisma.post.findMany({
      where: { userId: id },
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
    console.error('Get user posts error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}
