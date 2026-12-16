import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  MemberStatus,
  type MySignup,
  type SignupRequest,
} from '@gentle-brothers/shared';
import { PhoneCipher } from '../common/phone-cipher.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** 가입 신청 (AUTH-02, AUTH-03). 신청은 승인 대기(PENDING) 단원의 정보를 채우는 일이다. */
@Injectable()
export class SignupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: PhoneCipher,
  ) {}

  async getMine(memberId: string): Promise<MySignup> {
    const member = await this.prisma.member.findUnique({
      where: { id: memberId },
      include: { part: { select: { name: true } } },
    });
    if (!member) throw new NotFoundException();
    return {
      state: !member.appliedAt
        ? 'NOT_APPLIED'
        : member.rejectedAt
          ? 'REJECTED'
          : 'WAITING',
      // 로그인 직후 만든 단원의 이름은 OAuth 프로필 이름일 뿐이라, 신청 전에는 입력칸을 비워 두도록 내려주지 않는다.
      name: member.appliedAt ? member.name : '',
      partId: member.partId,
      partName: member.part?.name ?? null,
      kakaoTalkId: member.kakaoTalkId,
      hasPhone: member.phoneEncrypted !== null,
      appliedAt: member.appliedAt?.toISOString() ?? null,
      rejectReason: member.rejectedAt ? member.rejectReason : null,
    };
  }

  /**
   * 신청하거나, 승인 전에 내용을 고치거나, 반려 뒤 다시 신청한다. 모두 같은 요청이다.
   * - 전화번호를 비우면 이미 낸 번호를 그대로 둔다(번호 값은 신청자에게도 다시 내려주지 않으므로).
   * - 반려 뒤 다시 신청하면 반려 사유를 지우고 신청 시각을 새로 잡는다. 대기 중 수정은 신청 시각을 유지한다.
   */
  async submit(memberId: string, input: SignupRequest): Promise<MySignup> {
    const member = await this.prisma.member.findUnique({
      where: { id: memberId },
      select: { status: true, appliedAt: true, rejectedAt: true },
    });
    if (!member) throw new NotFoundException();
    if (member.status !== MemberStatus.PENDING) {
      throw new ConflictException({
        code: ApiErrorCode.SIGNUP_NOT_PENDING,
        message: '이미 승인된 단원은 가입 신청을 낼 수 없어요',
      });
    }

    const part = await this.prisma.part.findUnique({
      where: { id: input.partId },
      select: { isActive: true },
    });
    if (!part?.isActive) {
      throw new BadRequestException({
        code: ApiErrorCode.PART_NOT_AVAILABLE,
        message: '고를 수 없는 파트예요. 목록을 새로 불러와 주세요',
      });
    }

    const now = new Date();
    const keepAppliedAt = member.appliedAt && !member.rejectedAt;
    await this.prisma.member.update({
      where: { id: memberId },
      data: {
        name: input.name,
        partId: input.partId,
        kakaoTalkId: input.kakaoTalkId,
        ...(input.phone && { phoneEncrypted: this.cipher.encrypt(input.phone) }),
        appliedAt: keepAppliedAt ? member.appliedAt : now,
        privacyConsentedAt: now,
        rejectReason: null,
        rejectedAt: null,
      },
    });
    return this.getMine(memberId);
  }
}
