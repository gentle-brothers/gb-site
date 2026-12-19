import { Body, Controller, Delete, HttpCode, Post, Put } from '@nestjs/common';
import {
  avatarUploadRequestSchema,
  saveAvatarSchema,
  type AvatarUploadRequest,
  type SaveAvatarRequest,
} from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { AvatarService } from './avatar.service.js';

/** 내 프로필 사진. 신입을 포함한 모든 단원이 쓴다. */
@Controller('profile/avatar')
@AllowNewMember()
export class AvatarController {
  constructor(private readonly avatar: AvatarService) {}

  @Post('upload')
  @HttpCode(200)
  upload(@CurrentUser() user: AuthUser, @Body({ schema: avatarUploadRequestSchema }) body: AvatarUploadRequest) {
    return this.avatar.issueUpload(user.id, body);
  }

  @Put()
  save(@CurrentUser() user: AuthUser, @Body({ schema: saveAvatarSchema }) body: SaveAvatarRequest) {
    return this.avatar.save(user.id, body);
  }

  @Delete()
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser) {
    return this.avatar.remove(user.id);
  }
}
