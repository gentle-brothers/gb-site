import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import {
  createCommentSchema,
  setCommentHiddenSchema,
  setCommentVoteSchema,
  type CreateCommentRequest,
  type SetCommentHiddenRequest,
  type SetCommentVoteRequest,
} from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { PostCommentsService } from './post-comments.service.js';

/** 글 댓글. 글을 볼 수 있는 단원(신입 포함)이 쓰고, 권한은 서비스에서 검사한다. */
@Controller('posts/:postId/comments')
@AllowNewMember()
export class PostCommentsController {
  constructor(private readonly comments: PostCommentsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Param('postId', ParseUUIDPipe) postId: string) {
    return this.comments.list(user, postId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('postId', ParseUUIDPipe) postId: string,
    @Body({ schema: createCommentSchema }) body: CreateCommentRequest,
  ) {
    return this.comments.create(user, postId, body);
  }

  @Delete(':commentId')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('postId', ParseUUIDPipe) postId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ) {
    return this.comments.remove(user, postId, commentId);
  }

  @Patch(':commentId/hidden')
  @HttpCode(204)
  setHidden(
    @CurrentUser() user: AuthUser,
    @Param('postId', ParseUUIDPipe) postId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body({ schema: setCommentHiddenSchema }) body: SetCommentHiddenRequest,
  ) {
    return this.comments.setHidden(user, postId, commentId, body.hidden);
  }

  @Put(':commentId/vote')
  vote(
    @CurrentUser() user: AuthUser,
    @Param('postId', ParseUUIDPipe) postId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body({ schema: setCommentVoteSchema }) body: SetCommentVoteRequest,
  ) {
    return this.comments.vote(user, postId, commentId, body.vote);
  }
}
