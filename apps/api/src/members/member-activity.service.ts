import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class MemberActivityService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 단원이 앱에서 남긴 기록(출석, 투표)이 있는지. 가입 승인을 되돌릴 수 있는지 판단할 때 쓴다.
   * 출석과 투표 테이블은 아직 없어 항상 false다. 해당 모델을 만드는 작업에서 여기에 조회를 추가해야 한다.
   * (추가하지 않으면 기록이 생긴 뒤에도 승인을 되돌릴 수 있게 되므로, 모델 추가 PR의 체크리스트에 넣는다.)
   */
  hasRecordsSince(_memberId: string, _since: Date): Promise<boolean> {
    return Promise.resolve(false);
  }

  /**
   * 신입의 정단원 전환 조건에 세는 출석 횟수 (설계서 6.2).
   * 앱 출석(Attendance: 연습의 출석, 지각, 조퇴)과 과거 출석(LegacyAttendance)을 더한다.
   * Attendance 모델이 아직 없어 지금은 과거 출석만 센다. 모델을 만드는 작업에서 앱 출석 횟수를 더해야 한다.
   */
  async countPromotionAttendance(memberId: string): Promise<number> {
    return this.prisma.legacyAttendance.count({ where: { memberId } });
  }
}
