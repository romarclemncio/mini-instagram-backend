import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from '../middleware/auth';

const prisma = new PrismaClient();

export async function getProfile(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { username } = req.params;
    const currentUserId = req.user?.userId;

    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        fullName: true,
        bio: true,
        avatarUrl: true,
        isPrivate: true,
        createdAt: true,
        _count: {
          select: {
            posts: true,
            followers: true,
            following: true,
          },
        },
      },
    });

    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    let isFollowing = false;
    if (currentUserId) {
      const follow = await prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: currentUserId,
            followingId: user.id,
          },
        },
      });
      isFollowing = !!follow;
    }

    res.json({ ...user, isFollowing });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function updateProfile(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.userId;
    const { fullName, bio, isPrivate } = req.body;
    const file = req.file;

    const updateData: {
      fullName?: string;
      bio?: string;
      isPrivate?: boolean;
      avatarUrl?: string;
    } = {};

    if (fullName !== undefined) updateData.fullName = fullName;
    if (bio !== undefined) updateData.bio = bio;
    if (isPrivate !== undefined) updateData.isPrivate = isPrivate === 'true' || isPrivate === true;
    if (file) updateData.avatarUrl = `/uploads/${file.filename}`;

    const user = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        bio: true,
        avatarUrl: true,
        isPrivate: true,
        createdAt: true,
      },
    });

    res.json(user);
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function followUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const followerId = req.user!.userId;
    const followingId = req.params.id;

    if (followerId === followingId) {
      res.status(400).json({ message: 'Cannot follow yourself' });
      return;
    }

    const targetUser = await prisma.user.findUnique({ where: { id: followingId } });
    if (!targetUser) {
      res.status(404).json({ message: 'User not found' });
      return;
    }

    await prisma.follow.create({
      data: { followerId, followingId },
    });

    // Create notification
    await prisma.notification.create({
      data: {
        type: 'FOLLOW',
        userId: followingId,
        actorId: followerId,
      },
    });

    res.status(201).json({ message: 'Followed successfully' });
  } catch (error: unknown) {
    if ((error as { code?: string }).code === 'P2002') {
      res.status(409).json({ message: 'Already following this user' });
      return;
    }
    console.error('Follow user error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function unfollowUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    const followerId = req.user!.userId;
    const followingId = req.params.id;

    await prisma.follow.delete({
      where: {
        followerId_followingId: { followerId, followingId },
      },
    });

    res.json({ message: 'Unfollowed successfully' });
  } catch (error: unknown) {
    if ((error as { code?: string }).code === 'P2025') {
      res.status(404).json({ message: 'Not following this user' });
      return;
    }
    console.error('Unfollow user error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getFollowers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const currentUserId = req.user?.userId;

    const follows = await prisma.follow.findMany({
      where: { followingId: id },
      include: {
        follower: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const followers = await Promise.all(
      follows.map(async (f) => {
        let isFollowing = false;
        if (currentUserId) {
          const follow = await prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: currentUserId,
                followingId: f.follower.id,
              },
            },
          });
          isFollowing = !!follow;
        }
        return { ...f.follower, isFollowing };
      })
    );

    res.json(followers);
  } catch (error) {
    console.error('Get followers error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function getFollowing(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const currentUserId = req.user?.userId;

    const follows = await prisma.follow.findMany({
      where: { followerId: id },
      include: {
        following: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const following = await Promise.all(
      follows.map(async (f) => {
        let isFollowing = false;
        if (currentUserId) {
          const follow = await prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: currentUserId,
                followingId: f.following.id,
              },
            },
          });
          isFollowing = !!follow;
        }
        return { ...f.following, isFollowing };
      })
    );

    res.json(following);
  } catch (error) {
    console.error('Get following error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export async function searchUsers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { q } = req.query;
    const currentUserId = req.user?.userId;

    if (!q || typeof q !== 'string') {
      res.status(400).json({ message: 'Search query is required' });
      return;
    }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: q, mode: 'insensitive' } },
          { fullName: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        avatarUrl: true,
      },
      take: 20,
    });

    const usersWithFollowStatus = await Promise.all(
      users.map(async (user) => {
        let isFollowing = false;
        if (currentUserId) {
          const follow = await prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: currentUserId,
                followingId: user.id,
              },
            },
          });
          isFollowing = !!follow;
        }
        return { ...user, isFollowing };
      })
    );

    res.json(usersWithFollowStatus);
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}
