import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

export async function likePost(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const postId = req.params.id;

    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }

    await prisma.like.create({
      data: { userId, postId },
    });

    // Create notification if liking someone else's post
    if (post.userId !== userId) {
      await prisma.notification.create({
        data: {
          type: 'LIKE',
          userId: post.userId,
          actorId: userId,
          postId,
        },
      });
    }

    const likeCount = await prisma.like.count({ where: { postId } });

    res.status(201).json({ message: 'Post liked', likeCount });
  } catch (error: unknown) {
    if ((error as { code?: string }).code === 'P2002') {
      res.status(409).json({ message: 'Already liked this post' });
      return;
    }
    console.error('Like post error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function unlikePost(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const postId = req.params.id;

    await prisma.like.delete({
      where: {
        userId_postId: { userId, postId },
      },
    });

    const likeCount = await prisma.like.count({ where: { postId } });

    res.json({ message: 'Post unliked', likeCount });
  } catch (error: unknown) {
    if ((error as { code?: string }).code === 'P2025') {
      res.status(404).json({ message: 'Like not found' });
      return;
    }
    console.error('Unlike post error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}
