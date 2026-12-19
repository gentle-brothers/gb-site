import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service.js';

/** 파일 저장소(R2). 프로필 사진, 글 이미지, 악보가 같이 쓴다. */
@Global()
@Module({ providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
