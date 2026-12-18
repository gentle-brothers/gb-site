import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import {
  afterPartyResponseSchema,
  type AfterPartyResponseInput,
  eventVenueSchema,
  type EventVenueRequest,
  eventBulkSchema,
  eventInputSchema,
  eventListQuerySchema,
  type EventBulkInput,
  type EventInput,
  type EventListQuery,
  voteInputSchema,
  type VoteInput,
} from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { AfterPartyService } from './after-party.service.js';
import { EventsService } from './events.service.js';
import { VoteNotificationsService } from './vote-notifications.service.js';
import { VotesService } from './votes.service.js';

/**
 * 일정 (ST-04). 직책에 따라 할 수 있는 일이 달라서 @Roles를 두지 않고 서비스에서 검사한다(event-access.ts).
 * 승인 대기 단원은 가드에서 막힌다. 신입은 연습의 목록, 상세, 투표에만 들어올 수 있다.
 */
@Controller('events')
export class EventsController {
  constructor(
    private readonly events: EventsService,
    private readonly votes: VotesService,
    private readonly notices: VoteNotificationsService,
    private readonly parties: AfterPartyService,
  ) {}

  @Get('form-options')
  formOptions(@CurrentUser() user: AuthUser) {
    return this.events.formOptions(user);
  }

  /** 신입도 연습 일정은 본다. 연습만 보이게 거르는 것은 서비스가 한다. */
  @Get()
  @AllowNewMember()
  list(@CurrentUser() user: AuthUser, @Query({ schema: eventListQuerySchema }) query: EventListQuery) {
    return this.events.list(user, query);
  }

  @Get(':id')
  @AllowNewMember()
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.detail(user, id);
  }

  /** 투표 명단과 현황 */
  @Get(':id/votes')
  @AllowNewMember()
  roster(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.votes.roster(user, id);
  }

  @Put(':id/votes/me')
  @HttpCode(204)
  @AllowNewMember()
  vote(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: voteInputSchema }) body: VoteInput,
  ) {
    return this.votes.vote(user, id, body);
  }

  /** 미투표자에게 알림 보내기. 운영진과 파트 일정을 만든 담당만(서비스에서 검사) */
  @Post(':id/vote-nudge')
  nudge(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notices.nudge(user, id);
  }

  /** 뒤풀이 참석 응답. 당일까지 바꿀 수 있다. */
  @Put(':id/after-party/me')
  @HttpCode(204)
  @AllowNewMember()
  respondAfterParty(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: afterPartyResponseSchema }) body: AfterPartyResponseInput,
  ) {
    return this.parties.respond(user, id, body.attending);
  }

  /** 오픈채팅방 링크를 눌렀다는 기록 */
  @Post(':id/after-party/chat-click')
  @HttpCode(204)
  @AllowNewMember()
  chatClick(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.parties.recordChatClick(user, id);
  }

  /** 아직 링크를 누르지 않은 참석자에게 알림 보내기 */
  @Post(':id/after-party/chat-nudge')
  nudgeChat(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.parties.nudgeChat(user, id);
  }

  /** 뒤풀이 미응답자에게 알림 보내기. 권한은 참석 투표 알림과 같다. */
  @Post(':id/after-party/nudge')
  nudgeAfterParty(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notices.partyNudge(user, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: eventInputSchema }) body: EventInput) {
    return this.events.create(user, body);
  }

  /** 연습 일괄 등록 */
  @Post('venue')
  createVenue(@CurrentUser() user: AuthUser, @Body({ schema: eventVenueSchema }) body: EventVenueRequest) {
    return this.events.createVenue(user, body);
  }

  @Post('bulk')
  async createMany(
    @CurrentUser() user: AuthUser,
    @Body({ schema: eventBulkSchema }) body: EventBulkInput,
  ) {
    return { items: await this.events.createMany(user, body.events) };
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: eventInputSchema }) body: EventInput,
  ) {
    return this.events.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.remove(user, id);
  }
}
