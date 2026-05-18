import { Router } from 'express';
import { authenticate, optionalAuth } from '../middleware/auth';
import { upload } from '../middleware/upload';

import { register, login, logout } from '../controllers/authController';
import {
  getProfile,
  updateProfile,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
  searchUsers,
} from '../controllers/userController';
import {
  createPost,
  getFeed,
  getPost,
  deletePost,
  getUserPosts,
} from '../controllers/postController';
import { likePost, unlikePost } from '../controllers/likeController';
import { addComment, getComments, deleteComment } from '../controllers/commentController';
import { createStory, getStories, deleteStory } from '../controllers/storyController';
import { getNotifications, markRead } from '../controllers/notificationController';
import {
  getConversations,
  createConversation,
  getMessages,
  sendMessage,
} from '../controllers/messageController';
import { getExplorePosts } from '../controllers/exploreController';

const router = Router();

// Auth routes
router.post('/auth/register', register);
router.post('/auth/login', login);
router.post('/auth/logout', authenticate, logout);

// User routes
router.get('/users/search', optionalAuth, searchUsers);
router.get('/users/:username', optionalAuth, getProfile);
router.put('/users/profile', authenticate, upload.single('avatar'), updateProfile);
router.post('/users/:id/follow', authenticate, followUser);
router.delete('/users/:id/follow', authenticate, unfollowUser);
router.get('/users/:id/followers', optionalAuth, getFollowers);
router.get('/users/:id/following', optionalAuth, getFollowing);
router.get('/users/:id/posts', optionalAuth, getUserPosts);

// Post routes
router.post('/posts', authenticate, upload.single('image'), createPost);
router.get('/posts/feed', authenticate, getFeed);
router.get('/posts/:id', optionalAuth, getPost);
router.delete('/posts/:id', authenticate, deletePost);

// Like routes
router.post('/posts/:id/like', authenticate, likePost);
router.delete('/posts/:id/like', authenticate, unlikePost);

// Comment routes
router.post('/posts/:id/comments', authenticate, addComment);
router.get('/posts/:id/comments', optionalAuth, getComments);
router.delete('/comments/:id', authenticate, deleteComment);

// Story routes
router.post('/stories', authenticate, upload.single('image'), createStory);
router.get('/stories/feed', authenticate, getStories);
router.delete('/stories/:id', authenticate, deleteStory);

// Notification routes
router.get('/notifications', authenticate, getNotifications);
router.put('/notifications/read', authenticate, markRead);

// Message routes
router.get('/conversations', authenticate, getConversations);
router.post('/conversations/:userId', authenticate, createConversation);
router.get('/conversations/:id/messages', authenticate, getMessages);
router.post('/conversations/:id/messages', authenticate, sendMessage);

// Explore routes
router.get('/explore', optionalAuth, getExplorePosts);

export default router;
