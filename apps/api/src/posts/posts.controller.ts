import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  createPostSchema,
  postListQuerySchema,
  updatePostReactionsSchema,
  updatePostSchema,
  type CreatePostRequest,
  type PostListQuery,
  type UpdatePostReactionsRequest,
  type UpdatePostRequest,
} from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { PostsService } from './posts.service.js';

/**
 * 공지와 소식 (PO-01~03). 권한이 글 종류와 작성자에 따라 달라서 @Roles를 두지 않고 서비스에서 검사한다(post-access.ts).
 * 신입도 읽고 소식을 쓸 수 있다(기획서 4.1.1.1). 승인 대기 단원은 가드에서 막힌다.
 */
@Controller('posts')
@AllowNewMember()
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get('form-options')
  formOptions(@CurrentUser() user: AuthUser) {
    return this.posts.formOptions(user);
  }

  @Get('home')
  home(@CurrentUser() user: AuthUser) {
    return this.posts.home(user);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: postListQuerySchema }) query: PostListQuery) {
    return this.posts.list(user, query);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.posts.detail(user, id);
  }

  @Post(':id/read')
  @HttpCode(204)
  markRead(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.posts.markRead(user, id);
  }

  @Get(':id/reads')
  reads(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.posts.reads(user, id);
  }

  /** 반응을 한꺼번에 켜고 끈다. 이미 켠 것을 또 켜도 같은 결과다. */
  @Patch(':id/reactions')
  react(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updatePostReactionsSchema }) body: UpdatePostReactionsRequest,
  ) {
    return this.posts.react(user, id, body);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createPostSchema }) body: CreatePostRequest) {
    return this.posts.create(user, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updatePostSchema }) body: UpdatePostRequest,
  ) {
    return this.posts.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.posts.remove(user, id);
  }
}
